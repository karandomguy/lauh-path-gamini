import asyncio

import pytest

from server.english import LATIN
from server.match import contains, plain_words
from server.quiz import Quiz
from server.saaras import Heard, Word
from server.tale import tales
from server.voice import READY, SCRIPT

from .test_referee import FakeClient

TALES = tales("hi-IN")


@pytest.mark.parametrize("tale", TALES.values(), ids=lambda t: t.id)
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


def test_every_line_ships_with_the_game():
    assert {file.stem for file in READY.glob("*.mp3")} == set(SCRIPT)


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
        return [(n["type"], n.get("own") or n.get("text")) for n in news if n["type"] != "heard"]

    return asyncio.run(run())


def test_a_listed_word_counts_at_once_and_only_once():
    assert answers("lion", {0: "forest"}, ("अरे जंगल", False), ("अरे जंगल", True)) == [("right", "जंगल")]


def test_two_words_can_be_answered_in_any_order():
    assert answers("khichdi", {0: "pond", 1: "prize"}, ("पुरस्कार", False), ("तालाब", False)) == [("right", "पुरस्कार"), ("right", "तालाब")]


def test_a_good_word_that_we_forgot_counts_too():
    client = FakeClient(same={"idea": "सूझबूझ"})
    assert answers("crow", {0: "idea"}, ("सूझबूझ", True), client=client) == [("right", "सूझबूझ")]


def test_a_wrong_word_is_called_out_but_mumbling_is_not():
    assert answers("crow", {0: "idea"}, ("पानी", True), ("हाँ तो", True), ("तरकीब", True)) == [("wrong", "पानी"), ("right", "तरकीब")]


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
