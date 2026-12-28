"""What the player's word means.

Sarvam Prism says whether it means the same as the English one. It answers yes/no
questions with a probability instead of text, so there is nothing to parse and the
answer comes back fast enough for a game. Several words can go in one request.

If the word was wrong, Sarvam 105B says what it does mean, so you learn from it.
Both are served by Sarvam Token Factory.
"""

from __future__ import annotations

import json
import re

from sarvamai import AsyncSarvamAI

from . import diary
from .english import plain
from .match import borrowed, surely_borrowed
from .tale import screen_text, words

ASK = (
    "Someone said an English word by mistake and then replaced it with a word from their own Indian language. "
    "The replacement is «{own}». Would an ordinary speaker accept it as meaning the same thing in everyday talk?"
)
IN_SENTENCE = " The English word stands in the sentence given. Another form of the right word, such as the plural, is fine."
CRITERIA = {
    "true": "The replacement is an Indian-language word or phrase with the same everyday meaning.",
    "false": "It means something else, or it is only the English word in another script.",
}


async def same_meaning(client: AsyncSarvamAI, english: str, own: list[str], sentence: str = "") -> dict[str, float]:
    """How sure Prism is about each word, from 0 to 1."""
    ask = [w for w in own if plain(w) != plain(english) and not surely_borrowed(w, english)]  # Prism once let हार्डवर्क pass as “hard work”
    if not ask:
        return dict.fromkeys(own, 0.0)
    more, state = (IN_SENTENCE, {"english_word": english, "sentence": sentence}) if sentence else ("", {"english_word": english})
    with diary.timed("prism", english=english) as facts:
        reply = await client.decisions.create(
            model="sarvam-prism",
            state=state,
            questions={f"q{i}": {"type": "noul", "instructions": ASK.format(own=w) + more, "criteria": CRITERIA} for i, w in enumerate(ask)},
        )
        sure = {w: reply.answers[f"q{i}"].noul for i, w in enumerate(ask)}
        facts["sure"] = {word: round(chance, 2) for word, chance in sure.items()}
    return sure


TRANSLATE = """Someone playing a word game said a word in {language}. Speech recognition wrote it down.
Reply with JSON only: {{"means": "..."}}
"means" is what the word means in everyday English: one to three plain words, lower case, no explanation.
It is null if this is no real {language} word, or if it is just talk and not one word or phrase."""
SHORT = re.compile(r"[a-z][a-z' -]{1,28}")

translated: dict[tuple[str, str], str | None] = {}  # what 105B said before


def on_our_list(language: str, own: str) -> str | None:
    """What this word means, if one of the stories has it."""
    return next((english for english, accepts in words(language).items() if plain(own) in map(plain, accepts)), None)


async def in_english(client: AsyncSarvamAI, language: str, own: str) -> tuple[str | None, bool]:
    """What this word means, or nothing if we cannot say. And whether it is only English in Indian letters."""
    if english := on_our_list(language, own):  # our own words need no question
        return english, False
    if (language, own) not in translated:
        with diary.timed("105b", own=own) as facts:
            reply = await client.chat.completions_v2(
                model="sarvam-105b",
                messages=[
                    {"role": "system", "content": TRANSLATE.format(language=screen_text(language)["english"])},
                    {"role": "user", "content": own},
                ],
                response_format={"type": "json_object"},
                reasoning_effort=None,  # None is how the docs switch it off. The word "none" is refused
                temperature=0,
                max_tokens=40,
            )
            facts["answer"] = reply.choices[0].message.content
        means = str(json.loads(facts["answer"]).get("means") or "").strip().lower()
        if len(translated) > 5000:
            translated.clear()
        translated[language, own] = means if SHORT.fullmatch(means) and len(means.split()) <= 3 else None
    means = translated[language, own]
    return means, bool(means) and borrowed(own, means)
