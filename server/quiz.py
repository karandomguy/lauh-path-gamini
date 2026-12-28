"""Judges the answers in Dadi's stories.

Dadi has said one or two English words, and the player says what they are in
their own language. When the aliens come, four words are open at once. Our own
list answers at once, from partial text. If the player finds a word we did not
think of, Sarvam Prism decides. If Prism says no, Sarvam 105B says what the word
means, so the player learns from it.
"""

from __future__ import annotations

import asyncio
from dataclasses import dataclass, field

from .english import LATIN, plain
from .helpers import Helpers
from .match import contains, nearest, plain_words
from .meaning import in_english, on_our_list, same_meaning
from .saaras import Heard
from .tale import Tale, screen_text, words

SURE = 0.7  # how sure Prism must be. In real games a wrong word once got 0.67, and good ones 0.73 or more
PATIENCE = 1.5  # seconds. 105B takes 0.15 as a rule


@dataclass
class Question:
    id: int
    english: str
    accepts: list[str]
    sentence: str
    asked: set[str] = field(default_factory=set)  # words Prism has already seen


def without(said: list[str], own: list[str]) -> list[str]:
    """What was said, except for this word or phrase."""
    size = len(own)
    at = next((i for i in range(len(said) - size + 1) if contains(said[i : i + size], own)), None)
    return said if at is None else said[:at] + without(said[at + size :], own)


class Quiz(Helpers):
    def __init__(self, tale: Tale, client, language: str = "hi-IN"):
        super().__init__()
        self.tale, self.client, self.language = tale, client, language
        self.glue = {plain(word) for word in screen_text(language)["glue"]}  # words like "and", which are never an answer
        self.waiting: dict[int, Question] = {}
        self.rescued: list[str] | None = None  # while the aliens are here: the right answers so far
        self.pieces: dict[int, list[str]] = {}  # what was said since the last right answer
        self.used: dict[int, int] = {}  # how many words of a piece an answer has already used up
        self.tries = 0
        self.score = {"right": 0, "lost": 0}

    def ask(self, id: int, english: str) -> None:
        if english not in self.tale.accepts:
            return
        if self.rescued is not None:  # the aliens are gone, and Dadi goes on. What you said to them is no answer now
            for piece, said in self.pieces.items():
                self.used[piece] = self.used.get(piece, 0) + len(said)
            self.pieces, self.rescued = {}, None
        if not self.waiting:
            self.pieces = {}
        self.waiting[id] = Question(id, english, self.tale.accepts[english], self.tale.spoken(self.tale.line_of(english), {english}))

    def aliens(self, asked: dict[int, str]) -> None:
        """Four words from this ride at once, in any order and as quickly as you can say them."""
        known = words(self.language)
        self.pieces, self.rescued = {}, []
        self.waiting = {id: Question(id, english, known[english], "") for id, english in asked.items() if english in known}

    def lost(self, id: int) -> None:
        if self.waiting.pop(id, None):
            self.score["lost"] += 1

    def hear(self, heard: Heard) -> None:
        if not self.waiting:
            return
        text = " ".join(word.text for word in heard.words)
        fresh = plain_words(text)[self.used.get(heard.piece, 0) :]  # the final text repeats what partial text said
        if not fresh:
            return
        self.pieces[heard.piece] = fresh
        self.tries += 1
        self.tell("heard", text=text, final=heard.final)
        said = [word for piece in sorted(self.pieces) for word in self.pieces[piece]]
        for question in list(self.waiting.values()):
            if good := [own for own in question.accepts if contains(said, plain_words(own))]:
                # Two answers can sound alike, such as ବଣ and ବନ. Then take the one that was really said.
                self.right(question, next((own for own in good if set(plain_words(own)) <= set(said)), good[0]))
        # Some people read out Dadi's words around the gap. That is no answer, so it cannot be a wrong one.
        story = self.glue.union(*(plain_words(question.sentence) for question in self.waiting.values()))
        if not heard.final or not self.waiting:
            return
        for own in self.rescued or ():
            fresh = without(fresh, plain_words(own))
        english = next((word for word in fresh if LATIN.search(word)), None)
        if set(fresh) - story:
            own = [word.text.strip(" .,!?…।") for word in heard.words if set(plain_words(word.text)) & (set(fresh) - story)]
            if self.rescued:
                text = " ".join(own)
            self.start(self.ask_prism(text, fresh, story, english, " ".join(own)))
        elif english:  # they said Dadi's word again
            self.tell("english", text=english)

    def right(self, question: Question, own: str, by: str = "") -> None:
        """A good word. If it was not on our list, the player hears who let it through."""
        if self.waiting.pop(question.id, None):
            self.score["right"] += 1
            if self.rescued is not None:  # the next word may be on its way in the same breath
                self.rescued.append(own)
            else:
                for piece, said in self.pieces.items():  # so one word cannot answer the next question too
                    self.used[piece] = self.used.get(piece, 0) + len(said)
                self.pieces = {}
            self.tell("right", id=question.id, english=question.english, own=own, by=by)

    async def ask_prism(self, text: str, said: list[str], story: set[str], english: str | None, own: str) -> None:
        """Was it a good word that we did not list? If not, say so."""
        tries = [" ".join(said[i : i + size]) for size in (1, 2, 3) for i in range(len(said) - size + 1)]
        tries = [t for t in tries if not set(t.split()) <= story][-9:]

        async def settle(question: Question) -> bool:
            new = [t for t in tries if t not in question.asked]
            question.asked.update(new)
            sure = await same_meaning(self.client, question.english, new, question.sentence) if new else {}
            best = max(sure, key=sure.get, default=None)
            if best and sure[best] >= SURE and question.id in self.waiting:
                self.right(question, best, "prism")
                return True
            return False

        before, turn = len(self.waiting), self.tries
        found = await asyncio.gather(*(settle(q) for q in list(self.waiting.values())), return_exceptions=True)
        if any(f is True for f in found) or len(self.waiting) != before:
            return
        if english:
            return self.tell("english", text=english)
        just_talk = len(own.split()) > 2 or len(text.split()) > 4
        means, is_english = (None, False) if just_talk else await self.translate(own)
        if is_english:
            return self.tell("english", text=own)
        for question in list(self.waiting.values()):
            if means and means.rstrip("s") == question.english.rstrip("s"):  # Saaras wrote छंव, and 105B still knew it was shade
                return self.right(question, nearest(own, question.accepts) or own, "105b")
        if turn == self.tries:  # otherwise they are already trying another word
            self.tell("wrong", text=text, own=own, means=means, by="105b" if means and not on_our_list(self.language, own) else "")

    async def translate(self, own: str) -> tuple[str | None, bool]:
        """What the word means in English. The game never waits long for it."""
        try:
            return await asyncio.wait_for(in_english(self.client, self.language, own), PATIENCE)
        except Exception as error:  # the network and the SDK raise many kinds
            print(f"No meaning for {own}: {error!r}")
            return None, False
