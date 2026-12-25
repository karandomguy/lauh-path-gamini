import asyncio
import json
import re
from types import SimpleNamespace as Thing

import pytest

from server.english import LATIN, plain
from server.match import alike, contains, plain_words
from server.quiz import Quiz
from server.saaras import Heard, Word
from server.tale import MEANING, languages, screen_text, tales
from server.voice import READY, script

TALES, SCRIPT = tales("hi-IN"), script("hi-IN")


class FakeClient:
    """Answers like Prism and 105B, from small tables."""

    def __init__(self, same: dict | None = None, means: dict | None = None):
        self.same, self.means, self.asked = same or {}, means or {}, []
        self.decisions = Thing(create=self.decide)
        self.chat = Thing(completions=self.translate)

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
        return [(n["type"], n.get("means") or n.get("own") or n.get("text")) for n in news if n["type"] != "heard"]

    return asyncio.run(run())


def test_a_listed_word_counts_at_once_and_only_once():
    assert answers("lion", {0: "forest"}, ("अरे जंगल", False), ("अरे जंगल", True)) == [("right", "जंगल")]


def test_two_words_can_be_answered_in_any_order():
    assert answers("khichdi", {0: "pond", 1: "prize"}, ("पुरस्कार", False), ("तालाब", False)) == [("right", "पुरस्कार"), ("right", "तालाब")]


def test_a_good_word_that_we_forgot_counts_too():
    client = FakeClient(same={"idea": "सूझबूझ"})
    assert answers("crow", {0: "idea"}, ("सूझबूझ", True), client=client) == [("right", "सूझबूझ")]


def test_a_wrong_word_is_called_out_but_mumbling_is_not():
    assert answers("crow", {0: "idea"}, ("पानी", True), ("हाँ तो", True), ("तरकीब", True)) == [("wrong", "पानी"), ("means", "water"), ("right", "तरकीब")]


def test_a_wrong_word_is_explained():
    client = FakeClient(means={"पेड़": "tree", "महाराज": "great king", "क्या बोलेंगे": "what will they say then", "वन्य": "forest", "फ़ॉरेस्ट": None})
    ask = lambda text: answers("lion", {0: "forest"}, (text, True), client=client)
    assert ask("पेड़।") == [("wrong", "पेड़।"), ("means", "tree")]
    assert ask("घने पेड़ में") == [("wrong", "घने पेड़ में"), ("means", "tree")], "the words around the gap are not the answer"
    for nothing_to_say in ("क्या बोलेंगे?", "फ़ॉरेस्ट", "वन्य", "मुझे वो देखना है भाई"):
        assert ask(nothing_to_say) == [("wrong", nothing_to_say)]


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


def test_nothing_counts_when_no_word_is_wanted():
    assert answers("crow", {}, ("उपाय", True)) == [] and answers("crow", {0: "forest"}, ("जंगल", True)) == []


def test_every_line_has_its_meaning_with_the_same_english_words():
    for id, lines in MEANING.items():
        assert [set(re.findall(r"\{([^}]+)\}", line)) for line in lines] == [set(TALES[id].swaps(i)) for i in range(len(TALES[id].lines))], id
    for language in languages():
        for id, tale in tales(language).items():
            assert [set(tale.swaps(i)) for i in range(len(tale.lines))] == [set(TALES[id].swaps(i)) for i in range(len(tale.lines))], (language, id)
