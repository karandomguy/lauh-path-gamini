"""Dadi's new stories: what the writer sends, what we keep of it, and what Prism thinks."""

import asyncio
import json
import random
from types import SimpleNamespace as Thing

import pytest

from server import story
from server.quiz import Quiz
from server.saaras import Heard, Word
from server.tale import languages, more, tales, words

KNOWN = words("hi-IN")
LINES = [
    "एक बादशाह को रात में नींद नहीं आती थी।",
    "वह अपने महल में परेशान घूमता रहा।",
    "उसने मंत्रियों से सलाह माँगी।",
    "तभी एक बच्चे ने मीठा गाना गाया।",
    "गाना सुनकर बादशाह हँसे और सो गए।",
]


class FakeClient:
    """A writer, Prism and Translate, from what the test says."""

    def __init__(self, *stories, sure=None, english=""):
        self.stories, self.sure, self.english, self.asked = list(stories), sure or {}, english, []
        self.chat, self.decisions, self.text = Thing(completions_v2=self.write), Thing(create=self.decide), Thing(translate=self.translate)

    async def write(self, messages, **_):
        self.asked.append(messages[-1]["content"])
        said = self.stories.pop(0) if self.stories else {}
        return Thing(choices=[Thing(message=Thing(content=said if isinstance(said, str) else json.dumps(said)))])

    async def decide(self, model, state, questions):
        def guess(name, q):  # «king» in `sure` is about that word, and anything else is about the story with that title
            loan = name.startswith("loan")
            return next((sure for key, sure in self.sure.items() if (key in q["instructions"] if key[0] == "«" else key in state["title"] and not loan)), 0.05 if loan else 0.95)

        return Thing(answers={name: Thing(noul=guess(name, q)) for name, q in questions.items()})

    async def translate(self, input, **_):
        return Thing(translated_text=self.english)


def tale(lines=LINES, title="बादशाह की नींद") -> dict:
    return {"plot": "…", "title": title, "english": "The King's Sleep", "lines": lines}


def test_the_missed_words_and_new_ones_become_gaps():
    assert story.mark(LINES, "hi-IN", ["song", "king"], ["sleep", "palace", "advice", "river"]) == [
        "एक {बादशाह|king} को रात में नींद नहीं आती थी।",  # one gap in a line, and the word you missed goes first
        "वह अपने {महल|palace} में परेशान घूमता रहा।",
        "उसने मंत्रियों से {सलाह|advice} माँगी।",
        "तभी एक बच्चे ने मीठा {गाना|song} गाया।",
        "गाना सुनकर बादशाह हँसे और सो गए।",  # by now you have said it, so it can stay
    ]
    assert story.mark(LINES, "hi-IN", ["river"], ["king"]) is None and story.mark(LINES, "hi-IN", ["king", "sleep"], []) is None


def test_endings_and_spelling_do_not_matter_but_other_words_are_not_ours():
    assert story.mark(["दोस्तों ने गलती मानी।", "वह धीरे-धीरे चला,", "और बोला, माफ़ कीजिए महाराज!"], "hi-IN", ["friends", "slowly", "sorry"], ["mistake"]) == [
        "{दोस्तों|friends} ने गलती मानी।", "वह {धीरे-धीरे|slowly} चला,", "और बोला, {माफ़ कीजिए|sorry} महाराज!",
    ]
    assert story.mark(["यह मेरी गलती थी।"], "hi-IN", ["mistake"], []) == ["यह मेरी {ग़लती|mistake} थी।"]
    umbrella = ["वह बिना छाते के भीग रहा था।", "बहनों ने उसे छाता दिया।"]
    assert story.mark(umbrella, "hi-IN", ["umbrella"], [])[0] == "वह बिना {छाते|umbrella} के भीग रहा था।", "the first one, or it gives the answer away"
    assert story.mark(umbrella, "hi-IN", [], ["umbrella"]) == umbrella
    # In real tests these were taken for smile, mistake, justice and problem
    assert story.mark(["लड़की हँसी।", "वह भूल गया।", "एक इंसान आया।", "वह परेशान था।"], "hi-IN", [], list(KNOWN)) == ["लड़की हँसी।", "वह भूल गया।", "एक इंसान आया।", "वह परेशान था।"]


@pytest.mark.parametrize("bad", ["no JSON", {}, tale(LINES[:3]), tale([*LINES[:4], "फिर party हुई।"]), tale([*LINES[:4], "बस।"]), tale([*LINES, " ".join(LINES)]), tale([*LINES[:4], "एक {राज़|secret} था।"]), tale([None] * 6)])
def test_a_story_that_is_not_what_we_asked_for_is_dropped(bad):
    assert asyncio.run(story.write(FakeClient(bad), "hi-IN", ["king"], [])) is None


def best(client, missed=("king", "palace"), new=("advice", "song")):
    return asyncio.run(story.best(client, "hi-IN", list(missed), list(new)))


def test_two_words_you_missed_must_be_there_and_the_others_may():
    assert story.choose("hi-IN", ["idea", "empty", "stones", "help"], ["rain"]) == (["idea", "help"], ["empty", "stones", "rain"]), "not two from the crow's story, if we can"
    assert story.choose("hi-IN", ["idea", "empty"], ["rain"]) == (["idea", "empty"], ["rain"])
    assert story.choose("hi-IN", ["idea", "plan"], ["rain"]) == (["idea", "rain"], ["plan"]), "उपाय is both"
    assert story.choose("hi-IN", [], ["rain", "moon", "river"]) == (["rain", "moon"], ["river"])


def test_prism_picks_the_best_story():
    client = FakeClient(tale(title="पहली"), tale(title="दूसरी"), "oops", tale(title="तीसरी"), sure={"पहली": 0.6, "तीसरी": 0.7})
    assert best(client)["title"] == "दूसरी" and len(client.asked) == story.TRIES


def test_if_no_story_is_good_we_ask_once_more_and_then_a_fair_one_will_do():
    client = FakeClient(*[tale(title="ठीक")] * 4, tale(title="अच्छी"), sure={"ठीक": 0.7})
    assert best(client)["title"] == "अच्छी" and len(client.asked) == story.TRIES * story.ROUNDS
    assert best(FakeClient(tale(title="ठीक"), sure={"ठीक": 0.7}))["title"] == "ठीक"
    assert best(FakeClient(*[tale(title="कमज़ोर")] * 20, sure={"कमज़ोर": 0.4})) is None


def test_a_story_with_new_words_is_worth_more():
    old = tale([*LINES[:2], "उसने मंत्रियों से बात की।", "तभी एक बच्चे ने मीठा गीत गाया।", LINES[4]], title="पुरानी")
    assert best(FakeClient(old, tale(title="नई"), sure={"नई": 0.93}))["title"] == "नई"
    assert best(FakeClient(old))["title"] == "पुरानी", "but it is better than nothing"


def test_a_word_that_means_something_else_here_stays_a_word():
    lines = best(FakeClient(tale(), sure={"«advice»": 0.1}))["lines"]
    assert lines[2] == LINES[2] and "{गाना|song}" in lines[3]
    assert best(FakeClient(*[tale()] * 8, sure={"«king»": 0.1})) is None, "but the words you missed must be right"


def test_a_story_with_english_in_indian_letters_is_worth_less():
    """A real one asked a customer to wait: कस्टमर. Our own words are not asked about, whatever they look like."""
    loan = tale([*LINES[:4], "एक कस्टमर ने भी गाना सुना।"], title="उधार")
    told = best(FakeClient(loan, tale(title="अपनी"), sure={"«कस्टमर»": 0.9, "अपनी": 0.9, "«गाना» an": 0.9}))
    assert told["title"] == "अपनी" and best(FakeClient(loan, sure={"«कस्टमर»": 0.9}))["title"] == "उधार", "but it is better than nothing"


def test_dadi_does_not_say_every_word_in_english():
    lines = [f"फिर उसे {KNOWN[w][0]} की याद आई।" for w in ("king", "river", "rain", "gift", "letter", "guest", "moon", "village")]
    got = best(FakeClient(tale(lines)), missed=("king", "river"), new=("rain", "gift", "letter", "guest", "moon", "village"))["lines"]
    assert sum("{" in line for line in got) == story.MOST and "|king}" in got[0]


def test_a_story_with_many_words_to_win_back_is_worth_more():
    lines = [f"फिर उसे {KNOWN[w][0]} की याद आई।" for w in ("king", "palace", "advice", "song", "rain", "gift")]
    few = tale([*lines[:4], "वह बहुत थक गया था।", "फिर वह सो गया।"], title="थोड़े")
    assert best(FakeClient(few, tale(lines, title="बहुत"), sure={"बहुत": 0.94}), new=("advice", "song", "rain", "gift"))["title"] == "बहुत"


def test_the_browser_gets_all_it_needs(monkeypatch):
    async def say(language, who, text):
        return text.encode()

    client = FakeClient(tale(), english="1. A king could not sleep.\n2. He walked in his palace.\n3. He asked for advice.\n4. A child sang a song.\n5. The King slept.")
    monkeypatch.setattr(story, "sarvam", lambda: client), monkeypatch.setattr(story.voice, "say", say)
    got = asyncio.run(story.new_story("king,king,nonsense", "palace,song,king", "hi-IN"))
    assert got["again"] == ["king"] and got["fresh"] == ["palace", "song"]
    assert got["meaning"][:2] == ["A {king} could not sleep.", "He walked in his {palace}."] and got["meaning"][4] == "The King slept."
    assert list(got["voices"]) == ["title-new", "new-1-king", "new-2-palace", "new-3", "new-4-song", "new-5"]
    assert story.unseal("hi-IN", got["pass"]) == {"title": got["title"], "english": got["english"], "lines": got["says"]}
    assert got["accepts"]["king"][0] == "बादशाह" and "राजा" in got["pure"] and got["lines"][0][1] == {"text": "बादशाह", "english": "king"}


def test_lines_without_english_do_not_stop_the_story():
    told = story.retell("hi-IN", story.mark(LINES, "hi-IN", ["king"], []))
    in_english = lambda text: asyncio.run(story.in_english(FakeClient(english=text), "hi-IN", told))
    assert in_english("Nothing we can use") == [""] * 5 and in_english("1. A king.\n5. He slept.") == ["A {king}.", "", "", "", "He slept."]


@pytest.mark.parametrize("missed, language, code", [("", "hi-IN", 400), ("nonsense,king", "hi-IN", 400), ("nonsense,king", "ta-IN", 400), ("water,garden", "../text/hi-IN", 404)])
def test_nobody_can_ask_for_anything_else(missed, language, code):
    with pytest.raises(story.HTTPException) as refused:
        asyncio.run(story.new_story(missed, "", language))
    assert refused.value.status_code == code


def test_we_judge_a_new_story_by_our_own_lists_only():
    told = story.retell("hi-IN", ["{सिपाहियों|king} ने {दाँत|teeth} दिखाए।", "{कुछ भी|anything} {नदियों|river}"])
    assert set(told.accepts) == {"teeth", "river"} and told.accepts["teeth"][0] == "दाँत" and told.accepts["river"][:2] == ["नदियों", "नदी"]
    quiz = Quiz(told, None)
    quiz.ask(0, "teeth"), quiz.ask(1, "king")
    quiz.hear(Heard(False, 0, [Word("दाँत")]))
    assert quiz.events.qsize() == 2 and quiz.score["right"] == 1 and not quiz.waiting


@pytest.mark.parametrize("language", languages())
def test_the_new_words_are_good_answers_too(language):
    accepts, pure = more(language)
    assert 81 <= len(words(language)) <= 84 and all(len(set(own)) == len(own) for own in accepts.values())
    assert not set(accepts) & {english for tale in tales(language).values() for english in tale.accepts}
    assert not any("*" in own for owns in accepts.values() for own in owns) and pure
    assert not set(words(language)) - set(KNOWN), "the same English words in every language"
    scripts = {ord(c) >> 7 for owns in accepts.values() for own in owns for c in own if c.isalpha()}
    assert len(scripts) == 1, "a letter from another script"


def test_pure_words_have_a_star():
    assert {"वर्षा", "அறைகூவல்", "আগন্তুক", "തീവണ്ടി"} <= set().union(*(more(language)[1] for language in languages())) and "बारिश" not in more("hi-IN")[1]


# ---------- a story for a friend ----------


@pytest.mark.parametrize("language", languages())
def test_a_story_fits_into_a_link_and_comes_out_the_same(language):
    crow = tales(language)["crow"]
    theirs = {"title": f"“{crow.title}”", "english": "The Crow’s Party", "lines": [*crow.lines, "…।"]}
    link = story.seal(language, theirs)
    assert story.unseal(language, link) == theirs and len(link) < 120, "the old stories are cheap, because the packer knows them"
    assert set(link) <= set("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_")


def test_dadi_reads_only_our_own_stories(monkeypatch):
    link = story.seal("hi-IN", tale())
    assert len(link) < 220 and story.unseal("hi-IN", link)
    changed = [link[:-3] + "AAA", link[1:], "A" + link[1:], "", "é", "AAAAAAAAAAA", link + "A"]
    assert not any(story.unseal("hi-IN", bad) for bad in changed) and not story.unseal("mr-IN", link), "one of ours, but in another language"
    with pytest.raises(story.HTTPException) as refused:
        asyncio.run(story.new_story(same=changed[0]))
    assert refused.value.status_code == 404
    monkeypatch.setenv("SARVAM_API_KEY", "another")
    assert not story.unseal("hi-IN", link)


def test_a_friend_gets_the_same_story(monkeypatch):
    async def say(language, who, text):
        return text.encode()

    client = FakeClient(english="1. A king could not sleep.")
    monkeypatch.setattr(story, "sarvam", lambda: client), monkeypatch.setattr(story.voice, "say", say)
    marked = {**tale(story.mark(LINES, "hi-IN", ["king"], ["song"]))}
    got = asyncio.run(story.new_story(same=story.seal("hi-IN", marked)))
    assert not client.asked, "nobody writes anything new"
    assert got["title"] == marked["title"] and got["says"] == marked["lines"] and list(got["accepts"]) == ["king", "song"] and got["voices"]["new-1-king"]
    assert story.unseal("hi-IN", got["pass"]), "so the friend can send it back"


def test_the_writer_is_told_the_words_and_nothing_else():
    random.seed(1)
    client = FakeClient()
    asyncio.run(story.write(client, "hi-IN", ["king", "song"], list(more("hi-IN")[0])))
    assert "बादशाह (king), गाना (song)" in client.asked[0] and "{" not in client.asked[0].split("Reply with")[0]


@pytest.mark.parametrize("language", languages())
def test_every_language_can_have_new_stories(language):
    """The crow's own story, told back to us, has gaps for the words we ask for."""
    crow = tales(language)["crow"]
    lines = [crow.spoken(i, set()) for i in range(len(crow.lines))]
    must, maybe = story.choose(language, list(crow.accepts)[:2], list(words(language)))
    assert must == list(crow.accepts)[:2]
    client = FakeClient(tale(lines, crow.title))
    told = asyncio.run(story.write(client, language, must, maybe))
    assert told and {m[2] for line in told["lines"] for m in story.SWAP.finditer(line)} >= set(must)
    assert f"stories in {story.screen_text(language)['english']}" in client.asked[0] and words(language)[must[0]][0] in client.asked[0]
    text = story.screen_text(language)
    assert text["thinking"].endswith("…") and len(text["stations"]["story"]) == 2 and text["stations"]["story"] not in [text["stations"][k] for k in text["stations"] if k != "story"]


def test_a_word_alone_is_no_line_and_a_letter_from_another_script_is_a_mistake():
    lines = ["ଗୋଟିଏ ଜଙ୍ଗଲ ଥିଲା।", "ଜଙ୍ଗଲ", "ସେଠି ଜଣେ ଶିକାରୀ ଆସିଲା।", "ସେ ଭୁଲ କଲା।", "ପଶୁ", "ସେ ବହୁତ ଡରିଗଲା।", "ସେ ଘରକୁ ପଳାଇଲା।"]
    ask = lambda lines: asyncio.run(story.write(FakeClient(tale(lines, "ଶିକାରୀ")), "or-IN", ["hunter", "mistake"], ["forest", "animals"]))
    assert [line.split("|")[0] for line in ask(lines)["lines"]] == ["ଗୋଟିଏ {ଜଙ୍ଗଲ", "ସେଠି ଜଣେ {ଶିକାରୀ", "ସେ {ଭୁଲ", "ସେ ବହୁତ ଡରିଗଲା।", "ସେ ଘରକୁ ପଳାଇଲା।"]
    assert ask([*lines[:-1], "ସେ ઘରକୁ ପଳାଇଲା।"]) is None, "that ઘ is Gujarati"
