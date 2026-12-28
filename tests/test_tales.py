import asyncio
import json
import re
from types import SimpleNamespace as Thing

import pytest

from server.english import LATIN, plain
from server.match import alike, borrowed, contains, plain_words, surely_borrowed
from server.quiz import Quiz
from server.saaras import Heard, Word
from server.tale import MEANING, languages, screen_text, tales, words
from server.voice import READY, script

TALES, SCRIPT = tales("hi-IN"), script("hi-IN")


class FakeClient:
    """Answers like Prism and 105B, from small tables."""

    def __init__(self, same: dict | None = None, means: dict | None = None):
        self.same, self.means, self.asked = same or {}, means or {}, []
        self.decisions = Thing(create=self.decide)
        self.chat = Thing(completions_v2=self.translate)

    async def translate(self, messages, **_):
        return Thing(choices=[Thing(message=Thing(content=json.dumps({"means": self.means.get(messages[-1]["content"])})))])

    async def decide(self, model, state, questions):
        owns = {k: q["instructions"].split("«")[1].split("»")[0] for k, q in questions.items()}
        self.asked += owns.values()
        return Thing(answers={k: Thing(noul=0.9 if self.same.get(state["english_word"]) == own else 0.1) for k, own in owns.items()})


@pytest.mark.parametrize("tale", [pytest.param(tale, id=f"{code}-{tale.id}") for code in languages() for tale in tales(code).values()])
def test_every_answer_belongs_to_one_word_only(tale):
    for english, accepts in tale.accepts.items():
        assert len(set(accepts)) == len(accepts) and not any(LATIN.search(own) for own in accepts)
        for other, theirs in tale.accepts.items():
            if other != english:
                assert not any(contains(plain_words(a), plain_words(b)) for a in accepts for b in theirs), (english, other)


def test_pure_words_are_marked_and_the_mark_is_never_shown():
    crow = TALES["crow"].shown()
    assert crow["accepts"]["water"] == ["पानी", "जल", "नीर"] and "जल" in crow["pure"] and "पानी" not in crow["pure"]
    assert "*" not in str([t.shown() for t in TALES.values()]) + str(SCRIPT)


def test_dadi_can_say_every_line_both_ways():
    lion = TALES["lion"]
    assert lion.spoken(0, set()) == "एक घने जंगल में एक शेर सो रहा था।"
    assert lion.spoken(0, {"forest"}) == "एक घने forest में एक शेर सो रहा था।" == SCRIPT["lion-1-forest"][1]
    assert [w["text"] for w in lion.words(3)] == ["चूहा", "बोला", "माफ़ कीजिए", "महाराज", "छोड़", "दीजिए"]
    assert "tortoise-5-shade-sleep" in SCRIPT and "crow-7-hard_work" in SCRIPT


@pytest.mark.parametrize("language", [folder.name for folder in READY.iterdir()])
def test_every_line_ships_with_the_game(language):
    assert {file.stem for file in (READY / language).glob("*.mp3")} == set(script(language))


@pytest.mark.parametrize("language", languages())
def test_each_language_has_the_same_stories_and_all_its_words(language):
    for id, tale in tales(language).items():
        assert set(tale.accepts) == set(TALES[id].accepts) and len(tale.lines) == len(TALES[id].lines)
        assert all(len(own) >= 2 for own in tale.accepts.values())
        for english in tale.accepts:
            assert tale.spoken(tale.line_of(english), {english}).count(english) == 1
    text, hindi = screen_text(language), screen_text("hi-IN")
    for key in text:
        assert type(text[key]) is type(hindi[key]) and (not isinstance(text[key], str) or text[key].count("{") == hindi[key].count("{")), key


def test_other_scripts_are_as_forgiving_as_hindi():
    same = {"காட்டில்": "காடு", "తోటలో": "తోట", "ಕಾಡಿನಲ್ಲಿ": "ಕಾಡು", "জঙ্গলে": "জঙ্গল", "શિકારીએ": "શિકારી", "വെള്ളത്തിൽ": "വെള്ളം", "ਮੱਦਦ": "ਮਦਦ", "শিকারী": "শিকারি", "जंगलात": "जंगल"}
    assert not [said for said, wanted in same.items() if not alike(plain(said), plain(wanted))]
    assert not alike(plain("தோட்டம்"), plain("காடு")) and not alike(plain("ছায়া"), plain("ঘুম"))


def answers(tale: str, asked: dict[int, str], *said, client=None) -> list[tuple]:
    async def run():
        quiz = Quiz(TALES[tale], client or FakeClient())
        for id, english in asked.items():
            quiz.ask(id, english)
        for piece, (text, final) in enumerate(said):
            quiz.hear(Heard(final, piece, [Word(w) for w in text.split()]))
            while quiz.helpers:
                await asyncio.gather(*quiz.helpers)
        news = [quiz.events.get_nowait() for _ in range(quiz.events.qsize())]
        return [(n["type"], *[n[k] for k in ("own", "means", "text") if n.get(k)][: 2 if n.get("means") else 1]) for n in news if n["type"] != "heard"]

    return asyncio.run(run())


def test_a_listed_word_counts_at_once_and_only_once():
    assert answers("lion", {0: "forest"}, ("अरे जंगल", False), ("अरे जंगल", True)) == [("right", "जंगल")]


def test_two_words_can_be_answered_in_any_order():
    assert answers("khichdi", {0: "pond", 1: "prize"}, ("पुरस्कार", False), ("तालाब", False)) == [("right", "पुरस्कार"), ("right", "तालाब")]


def test_a_good_word_that_we_forgot_counts_too():
    client = FakeClient(same={"idea": "सूझबूझ"})
    assert answers("crow", {0: "idea"}, ("सूझबूझ", True), client=client) == [("right", "सूझबूझ")]


def test_a_wrong_word_is_called_out_but_mumbling_is_not():
    assert answers("crow", {0: "idea"}, ("पानी", True), ("हाँ तो", True), ("तरकीब", True)) == [("wrong", "पानी", "water"), ("right", "तरकीब")]


def test_hesitating_is_not_an_answer():
    assert answers("dadi", {0: "smile"}, ("हम्म।", True), ("अरे!", True), ("क्या कहते हैं उसे?", True), ("मुस्कान", True)) == [("right", "मुस्कान")]


def test_a_wrong_word_is_explained():
    client = FakeClient(means={"पेड़": "tree", "फ़ॉरेस्ट": "forest", "गार्डन": "garden", "देखना भाई": "to see brother"})
    ask = lambda text: answers("lion", {0: "forest"}, (text, True), client=client)
    assert ask("पेड़।") == ask("घने पेड़ में") == [("wrong", "पेड़", "tree")], "the words around the gap are not the answer"
    assert ask("कहानी ज़ोर से सुनाओ") == [("wrong", "कहानी ज़ोर सुनाओ")] and ask("मुझे वो देखना है भाई") == [("wrong", "देखना भाई")]
    assert ask("फ़ॉरेस्ट") == [("english", "फ़ॉरेस्ट")] and ask("गार्डन") == [("english", "गार्डन")]


def test_a_right_word_that_saaras_misheard_still_counts():
    assert answers("tortoise", {0: "shade"}, ("छंव", True), client=FakeClient(means={"छंव": "shade"})) == [("right", "छाँव")]
    assert answers("lion", {0: "forest"}, ("वनस्थली", True), client=FakeClient(means={"वनस्थली": "forests"})) == [("right", "वनस्थली")]


def test_borrowed_words_are_told_from_our_own():
    # What 105B said about these in a real test on 26 December
    borrowed_ones = {"फ़ॉरेस्ट": "forest", "गार्डन": "garden", "ফরেস্ট": "forest", "ફોરેસ્ટ": "forest", "ਗਾਰਡਨ": "garden", "ଫରେଷ୍ଟ": "forest", "கார்டன்": "garden", "గార్డెన్": "garden", "ಗಾರ್ಡನ್": "garden", "ഗാർഡൻ": "garden", "वॉटर": "water", "चैलेंज": "challenge", "डिसीज़न": "decision", "आइडिया": "idea", "हार्ड वर्क": "hard work"}
    our_own = {"मटका": "earthen pot", "फाड़ दिया": "tore apart", "तार": "wire", "दूध": "milk", "छंव": "shade", "বই": "book", "ਕਿਤਾਬ": "book", "ଘର": "home", "பால்": "milk", "ಬೆಕ್ಕು": "cat", "പൂച്ച": "cat", "ਰੁੱਖ": "tree"}
    assert [own for own, means in borrowed_ones.items() if not borrowed(own, means)] == []
    assert [own for own, means in our_own.items() if borrowed(own, means)] == []
    assert answers("crow", {0: "water"}, ("दाढ़", True)) == [("wrong", "दाढ़", "teeth")], "it sounds a bit like teeth, but it is on our list"


def test_prism_is_not_asked_about_english_in_indian_letters():
    # From a real game on 28 December: Prism said that हार्डवर्क means “hard work”, and the aliens let Sharma ji go.
    yes = FakeClient(same={"hard work": "हार्डवर्क", "garden": "गार्डन"}, means={"हार्डवर्क": "hard work", "गार्डन": "garden"})
    assert answers("crow", {0: "hard work"}, ("हार्डवर्क", True), client=yes) == [("english", "हार्डवर्क")]
    assert raid({5: "hard work", 6: "garden", 7: "water"}, (0, "हार्डवर्क पानी", True), client=yes) == [("right", "पानी"), ("english", "हार्डवर्क")]
    close = {own for language in languages() for english, owns in words(language).items() for own in owns if surely_borrowed(own, english)}
    assert close == {"ಮಾರುಕಟ್ಟೆ", "అదృష్టం"}, "only two of our own words sound so much like English, and they count before Prism is asked"


def test_dadis_own_english_is_not_an_answer():
    assert answers("lion", {0: "forest"}, ("forest", True)) == [("english", "forest")]
    assert answers("crow", {0: "garden"}, ("garden बोला है मैंने", True)) == [("english", "garden")]
    assert answers("lion", {0: "forest"}, ("forest", False)) == [], "they may not have finished"


def test_the_rest_of_a_right_answer_is_not_called_wrong():
    # From a real game: Saaras wrote महल, then महल के for the same breath, and people read out the words around the gap.
    async def run() -> list[str]:
        quiz = Quiz(TALES["khichdi"], FakeClient())
        quiz.ask(0, "palace"), quiz.ask(1, "heat")
        for final, piece, text in [(False, 0, "महल"), (True, 0, "महल के"), (True, 1, "दीये से"), (True, 2, "रसोई"), (False, 3, "गर्मी")]:
            quiz.hear(Heard(final, piece, [Word(w) for w in text.split()]))
            while quiz.helpers:
                await asyncio.gather(*quiz.helpers)
        return [news["type"] for news in (quiz.events.get_nowait() for _ in range(quiz.events.qsize())) if news["type"] != "heard"]

    assert asyncio.run(run()) == ["right", "wrong", "right"], "only रसोई was wrong"


def raid(asked: dict[int, str], *said, client=None) -> list[tuple]:
    async def run():
        quiz = Quiz(TALES["lion"], client or FakeClient())
        quiz.aliens(asked)
        for piece, text, final in said:
            quiz.hear(Heard(final, piece, [Word(w) for w in text.split()]))
            while quiz.helpers:
                await asyncio.gather(*quiz.helpers)
        return [(n["type"], n.get("own") or n.get("text")) for n in (quiz.events.get_nowait() for _ in range(quiz.events.qsize())) if n["type"] != "heard"]

    return asyncio.run(run())


FOUR = {5: "king", 6: "forest", 7: "idea", 8: "water"}  # from three different stories and the longer list


def test_the_aliens_want_four_words_in_any_order_even_in_one_breath():
    owns = [("right", "जंगल"), ("right", "पानी"), ("right", "राजा")]
    assert raid(FOUR, (0, "जंगल", False), (0, "जंगल पा", False), (0, "जंगल पानी", False), (0, "जंगल पानी राजा", True)) == owns, "a half-heard word is not used up"
    assert raid(FOUR, (0, "जंगल पानी", True), (1, "राजा", False)) == owns


def test_dadi_goes_on_with_her_story_when_the_aliens_are_gone():
    async def run() -> list[tuple]:
        quiz = Quiz(TALES["lion"], FakeClient())
        quiz.aliens({5: "forest", 6: "water"})
        quiz.hear(Heard(False, 0, [Word("जंगल")]))
        quiz.lost(6)
        quiz.ask(7, "forest")
        for final, piece, text in [(True, 0, "जंगल"), (False, 1, "वन"), (True, 1, "वन")]:
            quiz.hear(Heard(final, piece, [Word(text)]))
        return [(n["id"], n["own"]) for n in (quiz.events.get_nowait() for _ in range(quiz.events.qsize())) if n["type"] == "right"]

    assert asyncio.run(run()) == [(5, "जंगल"), (7, "वन")], "a word for the aliens is no answer to Dadi"


def test_a_wrong_word_in_a_hurry_is_told_apart_from_the_right_ones():
    client = FakeClient(same={"idea": "सूझबूझ"}, means={"मटका": "earthen pot"})
    assert raid(FOUR, (0, "जंगल मटका पानी", True), client=client) == [("right", "जंगल"), ("right", "पानी"), ("wrong", "मटका")]
    assert raid(FOUR, (0, "जंगल सूझबूझ", True), client=client) == [("right", "जंगल"), ("right", "सूझबूझ")]
    assert raid(FOUR, (0, "जंगल water", True)) == [("right", "जंगल"), ("english", "water")]
    assert raid({5: "nonsense"}, (0, "जंगल", True)) == [], "only words that the game knows"


def test_nothing_counts_when_no_word_is_wanted():
    assert answers("crow", {}, ("उपाय", True)) == [] and answers("crow", {0: "forest"}, ("जंगल", True)) == []


def test_every_line_has_its_meaning_with_the_same_english_words():
    for id, lines in MEANING.items():
        assert [set(re.findall(r"\{([^}]+)\}", line)) for line in lines] == [set(TALES[id].swaps(i)) for i in range(len(TALES[id].lines))], id
    for language in languages():
        for id, tale in tales(language).items():
            assert [set(tale.swaps(i)) for i in range(len(tale.lines))] == [set(TALES[id].swaps(i)) for i in range(len(tale.lines))], (language, id)
