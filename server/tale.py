"""Dadi's stories, and the words she can slip into English.

A line in data/tales looks like "एक घने {जंगल|forest} में एक शेर सो रहा था।". Dadi says
either word. When she says the English one, the player must give an own word.
A star marks pure Hindi, such as जल* for water. It scores double.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from functools import cache
from pathlib import Path

DATA = Path(__file__).parent.parent / "data"
TALES, TEXT, MORE = DATA / "tales", DATA / "text", DATA / "more"
MEANING = json.loads((DATA / "meaning.json").read_text("utf-8"))  # each story in English, the same in every language
SWAP = re.compile(r"\{([^|}]+)\|([^}]+)\}")


@dataclass(frozen=True)
class Tale:
    id: str
    title: str
    english: str
    lines: list[str]
    accepts: dict[str, list[str]]  # English word to own words: the everyday one, then the pure ones, then the rest
    pure: set[str]
    meaning: list[str]  # the lines in English

    def spoken(self, line: int, swapped: set[str]) -> str:
        """The line as Dadi says it."""
        return SWAP.sub(lambda m: m[2] if m[2] in swapped else m[1], self.lines[line])

    def line_of(self, english: str) -> int:
        return next(i for i, line in enumerate(self.lines) if f"|{english}}}" in line)

    def swaps(self, line: int) -> list[str]:
        return [m[2] for m in SWAP.finditer(self.lines[line])]

    def words(self, line: int) -> list[dict]:
        """The line cut into planks."""
        planks = []
        for bit in re.findall(r"\{[^}]+\}\S*|[^\s{]+", self.lines[line]):
            swap = SWAP.match(bit)
            plank = {"text": (swap[1] if swap else bit).strip("।,!?.…")}
            if swap:
                plank["english"] = swap[2]
            if bit[-1] in "।,!?":
                plank["pause"] = True  # Dadi takes a breath here
            planks.append(plank)
        return planks

    def shown(self) -> dict:
        lines = [self.words(i) for i in range(len(self.lines))]
        return {"id": self.id, "title": self.title, "english": self.english, "lines": lines, "meaning": self.meaning, "accepts": self.accepts, "pure": sorted(self.pure)}


def languages() -> list[str]:
    """Every language the game can be played in, Hindi first."""
    return sorted((file.stem for file in TEXT.glob("*.json")), key=lambda code: (code != "hi-IN", code))


@cache
def screen_text(language: str) -> dict:
    """What the screen, Dadi and the announcer say in this language."""
    return json.loads((TEXT / f"{language}.json").read_text("utf-8"))


def pack(language: str) -> dict:
    """All that the browser needs to play in this language."""
    text = {key: value for key, value in screen_text(language).items() if key != "glue"}
    known = [{"code": code, "name": screen_text(code)["language"], "english": screen_text(code)["english"]} for code in languages()]
    accepts, pure = more(language)
    return {"code": language, "languages": known, "text": text, "tales": [tale.shown() for tale in tales(language).values()], "more": {"accepts": accepts, "pure": sorted(pure)}}


def read(file: Path) -> list | dict:
    return json.loads(file.read_text("utf-8")) if file.exists() else []


def answers(listed: dict[str, list[str]]) -> tuple[dict[str, list[str]], set[str]]:
    """The words to accept for each English one, and which of them are pure."""
    starred = {english: [first, *sorted(others, key=lambda w: not w.endswith("*"))] for english, (first, *others) in listed.items()}
    accepts = {english: [own.rstrip("*") for own in words] for english, words in starred.items()}
    return accepts, {own[:-1] for words in starred.values() for own in words if own.endswith("*")}


@cache
def tales(language: str) -> dict[str, Tale]:
    found = {}
    for t in read(TALES / f"{language}.json"):
        first = {english: own for line in t["lines"] for own, english in SWAP.findall(line)}
        accepts, pure = answers({english: [own, *t["also"].get(english, [])] for english, own in first.items()})
        lines = [line.replace("*", "") for line in t["lines"]]
        found[t["id"]] = Tale(t["id"], t["title"], t["english"], lines, accepts, pure, MEANING[t["id"]])
    return found


@cache
def more(language: str) -> tuple[dict[str, list[str]], set[str]]:
    """Words that none of the stories have. Only Dadi's new stories use them, so not every language has some yet."""
    return answers(dict(read(MORE / f"{language}.json")))


@cache
def words(language: str) -> dict[str, list[str]]:
    """Every English word the game knows in this language, and what to accept for it."""
    return {english: accepts for tale in tales(language).values() for english, accepts in tale.accepts.items()} | more(language)[0]
