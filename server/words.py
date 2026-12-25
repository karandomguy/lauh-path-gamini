"""Own-language words for English ones.

A hand-checked list answers the common words at once. For anything else we ask
Sarvam 105B, and remember its answer for next time.
"""

from __future__ import annotations

import json
from pathlib import Path

from . import diary
from .english import LATIN, plain

ROOT = Path(__file__).parent.parent
NAMES = {
    "hi-IN": "Hindi", "bn-IN": "Bengali", "gu-IN": "Gujarati", "kn-IN": "Kannada", "ml-IN": "Malayalam",
    "mr-IN": "Marathi", "or-IN": "Odia", "pa-IN": "Punjabi", "ta-IN": "Tamil", "te-IN": "Telugu",
}  # fmt: skip

ASK = """A player speaking {language} used an English word by mistake. Help them find their own word.
Reply with JSON only: {{"name": true or false, "words": [...]}}.
"name" is true if it is the name of a person, place, company, product or app. Then "words" is empty.
Otherwise "words" holds 1 to 4 everyday {language} words or short phrases with the same meaning, most common first, in {language} script.
Never give the English word spelled in {language} letters. Persian, Arabic and Sanskrit words are all fine."""


class OwnWords:
    def __init__(self, language: str, folder: Path | None = None):
        self.language = language
        checked = ROOT / "data" / "own" / f"{language}.json"
        self.known: dict[str, list[str]] = json.loads(checked.read_text("utf-8")) if checked.exists() else {}
        self.file = (folder or diary.RECORDINGS) / f"learned-{language}.json"
        self.learned: dict[str, list[str] | None] = json.loads(self.file.read_text("utf-8")) if self.file.exists() else {}

    def __contains__(self, english: str) -> bool:
        return english in self.known

    def get(self, english: str) -> list[str]:
        return list(self.known.get(english) or self.learned.get(english) or [])

    async def learn(self, client, english: str) -> list[str] | None:
        """Own words for it, or None if it is a name."""
        if english not in self.learned:
            with diary.timed("105b", english=english) as facts:
                reply = await client.chat.completions(
                    model="sarvam-105b",
                    messages=[
                        {"role": "system", "content": ASK.format(language=NAMES[self.language])},
                        {"role": "user", "content": english},
                    ],
                    response_format={"type": "json_object"},
                    reasoning_effort=None,  # None is how the docs switch it off. The word "none" is refused
                    temperature=0.1,
                    max_tokens=160,
                )
                facts["answer"] = reply.choices[0].message.content
                answer = json.loads(facts["answer"])
            words = [w.strip() for w in answer.get("words", []) if isinstance(w, str) and plain(w) and not LATIN.search(plain(w))]
            self.learned[english] = None if answer.get("name") else words[:4]
            self.file.parent.mkdir(exist_ok=True)
            self.file.write_text(json.dumps(self.learned, ensure_ascii=False, indent=1), "utf-8")
        return self.learned[english]
