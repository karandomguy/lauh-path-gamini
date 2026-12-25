"""Decide which spoken words are English.

There are two signals, and each covers the other's weak spot:

1. Saaras in codemix mode writes English in Latin letters. That covers any
   English word, but only in final text, a moment after you said it.
2. A list of everyday English words as each Indian script spells them, such as
   "ऑफिस". It covers common words only, but it also works on partial text, while
   you are still talking.
"""

from __future__ import annotations

import json
import re
import unicodedata
from dataclasses import dataclass
from pathlib import Path

WORDS = Path(__file__).parent.parent / "data" / "words"
LATIN = re.compile(r"[a-z]")
NUKTA, CHANDRABINDU, ANUSVARA = "\u093c", "\u0901", "\u0902"
# Hindi adds these to borrowed words: टिकटें, ऑफिसों, मीटिंग्स
ENDINGS = ("ों", "ें", "्स")


def plain(word: str) -> str:
    """Drop case, punctuation and the spelling marks that vary between writers."""
    word = unicodedata.normalize("NFD", word).lower().replace(CHANDRABINDU, ANUSVARA)
    kept = (c for c in word if unicodedata.category(c)[0] in "LMN" and c != NUKTA)
    return unicodedata.normalize("NFC", "".join(kept))


@dataclass(frozen=True)
class English:
    word: str  # the English word, in Latin letters
    by: str  # "codemix" or "list"


class Spotter:
    def __init__(self, language: str):
        file = WORDS / f"{language}.json"
        table = json.loads(file.read_text("utf-8")) if file.exists() else {}
        self.known = {plain(s): english for english, spellings in table.items() for s in spellings.split()}

    def __call__(self, word: str) -> English | None:
        word = plain(word)
        if LATIN.search(word):
            return English(word, "codemix")
        if word in self.known:
            return English(self.known[word], "list")
        for ending in ENDINGS:
            if word.endswith(ending) and word[: -len(ending)] in self.known:
                return English(self.known[word[: -len(ending)]], "list")
        return None
