"""Ask Sarvam Prism whether your own word means the same as the English one.

Prism answers yes/no questions with a probability instead of text, so there is
nothing to parse and the answer comes back fast enough for a game. Several
words can go in one request.
"""

from __future__ import annotations

from sarvamai import AsyncSarvamAI

from . import diary
from .english import plain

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
    ask = [w for w in own if plain(w) != plain(english)]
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
