"""The rules of the game: which English word cracks the track, and what mends it.

People who speak two languages drop in an English word every couple of seconds.
If every slip were dangerous, nobody would last the minute. So one crack is
dangerous at a time, and the other slips are only counted.
"""

from __future__ import annotations

import time
from dataclasses import dataclass, field

from .english import Spotter, plain
from .helpers import Helpers
from .match import GLUE, contains, plain_words
from .meaning import same_meaning
from .saaras import Heard
from .words import OwnWords

GRACE = 1.2  # seconds of peace after a crack is settled
SURE = 0.75  # how sure Prism must be before it mends a crack
# Codemix sometimes writes a Hindi "or" or "to" in Latin letters, and "I" belongs to "I think".
LITTLE = set("a an and am are as at be by do for he i if in is it me my no of off oh ok on or so that the this to up us we".split())


@dataclass
class Slip:
    """One English word, or a phrase such as "I think"."""

    id: int
    english: str
    piece: int
    at: int  # which word of the piece
    nth: int  # the same word can come up twice in one piece
    state: str = "counted"  # counted, open, mended, lost, forgiven
    accepts: list[str] = field(default_factory=list)  # own words for it, the best one first
    mended_by: str = ""
    asked: set[str] = field(default_factory=set)  # words Prism has already turned down


class Referee(Helpers):
    """Listens to judged words and tells the browser what they do to the track."""

    def __init__(self, language: str, own: OwnWords, client):
        super().__init__()
        self.spot, self.own, self.client = Spotter(language), own, client
        self.pieces: dict[int, list[dict]] = {}
        self.slips: list[Slip] = []
        self.quiet_until = 0.0

    # ---------- what the player said ----------

    def hear(self, heard: Heard) -> None:
        words = self.join(heard)
        self.pieces[heard.piece] = words
        self.tell("final" if heard.final else "partial", piece=heard.piece, words=words)
        self.find_slips(heard.piece, words, heard.final)
        self.try_to_mend(heard.final)

    def join(self, heard: Heard) -> list[dict]:
        """Mark the English words, and join the ones that form a known phrase."""
        words = []
        for word in heard.words:
            english = self.spot(word.text)
            words.append({"text": word.text.strip("।,.?!\"“”"), "english": english.word if english else None})
        i = 0
        while i < len(words) - 1:
            for size in (4, 3, 2):
                run = words[i : i + size]
                phrase = " ".join(w["english"] or "?" for w in run)
                if len(run) == size and phrase in self.own:
                    words[i : i + size] = [{"text": " ".join(w["text"] for w in run), "english": phrase}]
                    break
            i += 1
        return words

    def find_slips(self, piece: int, words: list[dict], final: bool) -> None:
        seen: dict[str, int] = {}
        here = {(s.english, s.nth): s for s in self.slips if s.piece == piece}
        for at, word in enumerate(words):
            english = word["english"]
            if not english or english in LITTLE:
                continue
            nth = seen[english] = seen.get(english, 0) + 1
            if slip := here.pop((english, nth), None):
                if slip.at != at:
                    slip.at = at
                    self.tell_of("move", slip)
                continue
            slip = Slip(len(self.slips), english, piece, at, nth, accepts=self.own.get(english))
            self.slips.append(slip)
            self.crack(slip)
        if final:  # partial text guessed these, and the final text took them back
            for slip in here.values():
                self.settle(slip, "forgiven")

    def crack(self, slip: Slip) -> None:
        busy = any(s.state == "open" for s in self.slips) or time.monotonic() < self.quiet_until
        slip.state = "counted" if busy else "open"
        self.tell_of("chip" if busy else "crack", slip)
        if not slip.accepts:
            self.start(self.learn(slip))

    # ---------- finding your own word ----------

    def said_since(self, slip: Slip) -> list[str]:
        words = self.pieces.get(slip.piece, [])[slip.at + 1 :]
        for piece in sorted(p for p in self.pieces if p > slip.piece):
            words = words + self.pieces[piece]
        return [plain(w["text"]) for w in words if not w["english"] and plain(w["text"])]

    def try_to_mend(self, final: bool = False) -> None:
        slip = next((s for s in self.slips if s.state == "open"), None)
        if not slip:
            return
        said = self.said_since(slip)
        for own in slip.accepts:
            if contains(said, plain_words(own)):
                return self.mend(slip, own)
        if final:
            tail = said[-8:]
            pairs = [" ".join(p) for p in zip(tail, tail[1:])]
            new = [w for w in tail + pairs if w not in slip.asked and not set(w.split()) <= GLUE]
            if new:
                slip.asked.update(new)
                self.start(self.ask_prism(slip, new))

    async def ask_prism(self, slip: Slip, words: list[str]) -> None:
        sure = await same_meaning(self.client, slip.english, words)
        best = max(sure, key=sure.get, default=None)
        if best and sure[best] >= SURE and slip.state == "open":
            self.mend(slip, best)

    async def learn(self, slip: Slip) -> None:
        """Our list does not know this word, so ask Sarvam 105B."""
        found = await self.own.learn(self.client, slip.english)
        if found is None:
            return self.settle(slip, "forgiven")  # a name or a brand, which has no other word
        slip.accepts = found
        if slip.state == "open":
            self.tell_of("hint", slip)
            self.try_to_mend()

    # ---------- settling a crack ----------

    def mend(self, slip: Slip, own: str) -> None:
        slip.mended_by = own
        self.settle(slip, "mended")

    def lost(self, id: int) -> None:
        if 0 <= id < len(self.slips) and self.slips[id].state == "open":
            self.settle(self.slips[id], "lost")

    def settle(self, slip: Slip, state: str) -> None:
        if slip.state == "open":
            self.quiet_until = time.monotonic() + GRACE
        elif state != "forgiven":
            return
        slip.state = state
        self.tell_of({"mended": "mend", "lost": "lost", "forgiven": "forgive"}[state], slip)

    def tell_of(self, what: str, slip: Slip) -> None:
        hint = slip.accepts[0] if slip.accepts else None
        self.tell(what, id=slip.id, piece=slip.piece, at=slip.at, english=slip.english, hint=hint, own=slip.mended_by)

    def summary(self) -> dict:
        words = [w for piece in sorted(self.pieces) for w in self.pieces[piece]]
        return {
            "own": sum(not w["english"] for w in words),
            "slips": [
                {"english": s.english, "own": s.mended_by or (s.accepts[0] if s.accepts else ""), "state": s.state}
                for s in self.slips
                if s.state != "forgiven"
            ],
        }
