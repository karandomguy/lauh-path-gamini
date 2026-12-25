"""Judges the answers in Dadi's stories.

Dadi has said one or two English words, and the player says what they are in
their own language. Our own list answers at once, from partial text. If the player finds a
word we did not think of, Sarvam Prism decides.
"""

from __future__ import annotations

import asyncio
from dataclasses import dataclass, field

from .english import plain
from .helpers import Helpers
from .match import contains, plain_words
from .meaning import same_meaning
from .saaras import Heard
from .tale import Tale

SURE = 0.6  # how sure Prism must be. Wrong words get 0.3 at most in our notes


@dataclass
class Question:
    id: int
    english: str
    accepts: list[str]
    sentence: str
    asked: set[str] = field(default_factory=set)  # words Prism has already seen


class Quiz(Helpers):
    def __init__(self, tale: Tale, client, glue: list[str] = ()):
        super().__init__()
        self.tale, self.client = tale, client
        self.glue = {plain(word) for word in glue}  # words like "and", which are never an answer
        self.waiting: dict[int, Question] = {}
        self.pieces: dict[int, list[str]] = {}  # what was said since the last right answer
        self.used: dict[int, int] = {}  # how many words of a piece an answer has already used up
        self.score = {"right": 0, "lost": 0}

    def ask(self, id: int, english: str) -> None:
        if english not in self.tale.accepts:
            return
        if not self.waiting:
            self.pieces = {}
        self.waiting[id] = Question(id, english, self.tale.accepts[english], self.tale.spoken(self.tale.line_of(english), {english}))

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
        self.tell("heard", text=text, final=heard.final)
        said = [word for piece in sorted(self.pieces) for word in self.pieces[piece]]
        for question in list(self.waiting.values()):
            if good := [own for own in question.accepts if contains(said, plain_words(own))]:
                # Two answers can sound alike, such as ବଣ and ବନ. Then take the one that was really said.
                self.right(question, next((own for own in good if set(plain_words(own)) <= set(said)), good[0]))
        # Some people read out Dadi's words around the gap. That is no answer, so it cannot be a wrong one.
        story = self.glue.union(*(plain_words(question.sentence) for question in self.waiting.values()))
        if heard.final and self.waiting and set(fresh) - story:
            self.start(self.ask_prism(text, fresh, story))

    def right(self, question: Question, own: str) -> None:
        if self.waiting.pop(question.id, None):
            self.score["right"] += 1
            for piece, words in self.pieces.items():  # so one word cannot answer the next question too
                self.used[piece] = self.used.get(piece, 0) + len(words)
            self.pieces = {}
            self.tell("right", id=question.id, english=question.english, own=own)

    async def ask_prism(self, text: str, said: list[str], story: set[str]) -> None:
        """Was it a good word that we did not list? If not, say so."""
        tries = [" ".join(said[i : i + size]) for size in (1, 2, 3) for i in range(len(said) - size + 1)]
        tries = [t for t in tries if not set(t.split()) <= story][-9:]

        async def settle(question: Question) -> bool:
            new = [t for t in tries if t not in question.asked]
            question.asked.update(new)
            sure = await same_meaning(self.client, question.english, new, question.sentence) if new else {}
            best = max(sure, key=sure.get, default=None)
            if best and sure[best] >= SURE and question.id in self.waiting:
                self.right(question, best)
                return True
            return False

        before = len(self.waiting)
        found = await asyncio.gather(*(settle(q) for q in list(self.waiting.values())), return_exceptions=True)
        if not any(f is True for f in found) and len(self.waiting) == before:
            self.tell("wrong", text=text)
