import asyncio
from types import SimpleNamespace as Thing

from server.referee import Referee
from server.saaras import Heard, Word
from server.words import OwnWords


class FakeClient:
    """Answers like Prism and 105B, from a small table."""

    def __init__(self, same: dict | None = None, words: dict | None = None):
        self.same, self.words, self.asked = same or {}, words or {}, []
        self.decisions = Thing(create=self.decide)
        self.chat = Thing(completions=self.complete)

    async def decide(self, model, state, questions):
        owns = {k: q["instructions"].split("«")[1].split("»")[0] for k, q in questions.items()}
        self.asked += owns.values()
        return Thing(answers={k: Thing(noul=0.9 if self.same.get(state["english_word"]) == own else 0.1) for k, own in owns.items()})

    async def complete(self, messages, **_):
        return Thing(choices=[Thing(message=Thing(content=self.words[messages[-1]["content"]]))])


def ride(tmp_path, client, *said) -> list[dict]:
    """Say things to a referee. A tuple is (piece, text, final?), a function is called with the referee."""

    async def run():
        referee = Referee("hi-IN", OwnWords("hi-IN", tmp_path), client)
        for item in said:
            if callable(item):
                item(referee)
            else:
                piece, text, final = item
                referee.hear(Heard(final, piece, [Word(w) for w in text.split()]))
            while referee.helpers:
                await asyncio.gather(*referee.helpers)
        events = []
        while not referee.events.empty():
            events.append(referee.events.get_nowait())
        return events, referee.summary()

    events, summary = asyncio.run(run())
    return [e for e in events if e["type"] not in ("partial", "final")], summary


def kinds(events):
    return [(e["type"], e["english"]) for e in events]


def test_a_common_word_cracks_from_partial_text_and_once_only(tmp_path):
    events, _ = ride(tmp_path, FakeClient(), (0, "मैं ऑफिस", False), (0, "मैं ऑफिस गया", False), (0, "मैं office गया", True))
    assert kinds(events) == [("crack", "office")]
    assert events[0]["at"] == 1 and events[0]["hint"] == "दफ़्तर"


def test_your_own_word_mends_it_even_with_an_ending_or_another_spelling(tmp_path):
    events, summary = ride(tmp_path, FakeClient(), (0, "मैं office गया", True), (1, "मतलब दफ्तरों", False))
    assert kinds(events) == [("crack", "office"), ("mend", "office")]
    assert summary["slips"] == [{"english": "office", "own": "दफ़्तर", "state": "mended"}]


def test_a_word_said_before_the_slip_does_not_count(tmp_path):
    events, _ = ride(tmp_path, FakeClient(), (0, "दफ़्तर नहीं office", True))
    assert kinds(events) == [("crack", "office")]


def test_only_one_crack_is_dangerous_at_a_time(tmp_path):
    events, summary = ride(tmp_path, FakeClient(), (0, "मैं office में meeting कर रहा था", True))
    assert kinds(events) == [("crack", "office"), ("chip", "meeting")]
    assert [s["state"] for s in summary["slips"]] == ["open", "counted"]


def test_a_known_phrase_is_one_slip(tmp_path):
    events, _ = ride(tmp_path, FakeClient(), (0, "तो I think तैयार है", True))
    assert kinds(events) == [("crack", "i think")] and events[0]["at"] == 1


def test_little_words_never_crack(tmp_path):
    assert ride(tmp_path, FakeClient(), (0, "वह or मैं to गए", True))[0] == []


def test_prism_accepts_a_word_we_did_not_list(tmp_path):
    client = FakeClient(same={"office": "कामकाजगाह"})
    events, summary = ride(tmp_path, client, (0, "मैं office गया", True), (1, "मेरा कामकाजगाह बड़ा है", True))
    assert kinds(events) == [("crack", "office"), ("mend", "office")]
    assert summary["slips"][0]["own"] == "कामकाजगाह" and "है" not in client.asked


def test_an_unknown_word_gets_its_hint_from_105b_and_is_remembered(tmp_path):
    client = FakeClient(words={"niece": '{"name": false, "words": ["भतीजी", "niece"]}'})
    events, _ = ride(tmp_path, client, (0, "मेरी niece आई", True), (1, "भतीजी", False))
    assert kinds(events) == [("crack", "niece"), ("hint", "niece"), ("mend", "niece")]
    assert OwnWords("hi-IN", tmp_path).get("niece") == ["भतीजी"]


def test_names_are_forgiven(tmp_path):
    events, summary = ride(tmp_path, FakeClient(words={"zomato": '{"name": true, "words": []}'}), (0, "मैंने zomato से", True))
    assert kinds(events) == [("crack", "zomato"), ("forgive", "zomato")] and summary["slips"] == []


def test_final_text_can_take_back_a_guess(tmp_path):
    events, _ = ride(tmp_path, FakeClient(), (0, "मैं ऑफिस", False), (0, "मैं आफ़त", True))
    assert kinds(events) == [("crack", "office"), ("forgive", "office")]


def test_a_lost_crack_stays_lost(tmp_path):
    events, summary = ride(tmp_path, FakeClient(), (0, "मैं office गया", True), lambda r: r.lost(0), (1, "दफ़्तर", True))
    assert kinds(events) == [("crack", "office"), ("lost", "office")] and summary["slips"][0]["state"] == "lost"
