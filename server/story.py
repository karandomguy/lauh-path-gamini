"""A new story from Dadi, made from words you missed and words you have not met.

Gemma 4 writes four at once. We keep those that have the words we need, and Sarvam Prism
picks the best one: it says how likely it is that a story makes sense, is well told and ends with a
smile. It works in all our languages. Then Sarvam Translate puts it in English for the screen, and Bulbul speaks it as Dadi.
"""

from __future__ import annotations

import asyncio
import json
import random
import re
from base64 import b64encode

from fastapi import APIRouter, HTTPException
from sarvamai import AsyncSarvamAI

from . import diary, voice
from .english import LATIN, plain
from .match import alike, plain_words
from .sarvam import sarvam
from .tale import SWAP, Tale, languages, more, screen_text, tales, words

WRITER = "gemma4"  # wrote better stories than Sarvam 105B in our tests, and as good ones as DeepSeek in less time
TRIES, ROUNDS = 4, 2
GOOD, FAIR = 0.5, 0.25  # how sure Prism must be to stop looking, and to tell the best we have at all
NEW = [0.6, 0.9, 1.0]  # what a story is worth with no new word, with one, and with more
MANY = [0, 0.3, 0.5, 0.75, 0.95, 1.0]  # and with so many words to win back in all. A ride should not get slower at the end
MEANT = {"must": 0.3, "maybe": 0.6}  # and of a word, before Dadi says it in English
MOST = 7  # words that Dadi says in English in one story
PATIENCE = 25  # seconds for everything

HEROES = [
    "a clever monkey", "a lazy cat", "a talkative parrot", "a greedy fox", "an elephant who loves to sing", "a tiny mouse with a big plan",
    "a little girl who asks too much", "a boy with a kite", "an old tailor", "a forgetful magician", "a king who cannot sleep", "a shy bear",
    "a proud rooster", "a hungry traveller", "an owl who is afraid of the dark", "a donkey who thinks he is a horse", "a goat who eats everything",
    "a camel who sees the sea for the first time", "a cloud that does not want to rain", "a cook who puts salt in everything",
    "a barber who talks too much", "a grandmother who learns to fly a kite", "a potter with a very slow donkey", "a crow who wants to dance like a peacock",
]
WRITE = """You write tiny stories in {language} that a grandmother tells children. They are simple, clear and a little funny. Here is one:

{example}

Now write a new one, about {heroes}.
These words must be in it, and each must have a real part in the story: {must}.
Use four or five of these as well, in different lines. Take the ones that fit the story best, and never force one: {maybe}.
Write each of these words exactly as it is given here, and build its sentence so that this form is correct in it.

First think of the plot: what the hero wants, what goes wrong, and a funny or sweet surprise at the end.
Then tell it in seven or eight lines. Each line is one short sentence of 5 to 11 words, in simple spoken {language}. Each line follows from the one before. A child who hears the story once must understand who does what, and why.
Every line is a full sentence, and never only a word. Use no brackets and no English words, not even in {language} letters: no “plan”, no “cheese”, no “party”.

Reply with JSON only:
{{"plot": "one sentence in English", "title": "the name of the story in {language}, 2 to 4 words", "english": "the same name in English", "lines": ["the lines in {language}"]}}"""

STORY = {
    "sense": (
        "Does this short story make sense? Every line must follow from the ones before, so that a child who hears it once understands who does what and why.",
        "One clear story with a real ending. Nothing appears or happens without a reason.",
        "A line does not fit, somebody or something appears for no reason, or the end has nothing to do with the start.",
    ),
    "language": (
        "Is every line correct, natural spoken {language}, the way a grandmother would say it?",
        "Grammar, gender and word choice are right in every line.",
        "At least one line has a grammar mistake, a wrong gender or a phrase that nobody would say.",
    ),
    "smile": (
        "Would a child smile at the end of this story?",
        "It ends with something funny, sweet or surprising, and it is kind.",
        "It just stops, or it is sad, cruel or frightening.",
    ),
}
WORD = (
    "In the line «{line}», does «{own}» mean the same as the English word «{english}»?",
    "Here it means {english}, and it is the same kind of word.",
    "Here it means something else, or it is another kind of word, such as a verb instead of a noun.",
)

router = APIRouter()


# ---------- choosing the words ----------


def choose(language: str, missed: list[str], new: list[str]) -> tuple[list[str], list[str]]:
    """Two words that must be in the story, and others that may be. The words you missed go first.

    Three words from the crow's story make the crow's story again, so the second comes from another one if it can."""
    known, home = words(language), {english: tale.id for tale in tales(language).values() for english in tale.accepts}
    must = missed[:1]
    for word in [*sorted(missed[1:], key=lambda w: home.get(w) == home.get(missed[0])), *new]:
        if len(must) < 2 and word not in must and not any(set(known[word]) & set(known[m]) for m in must):  # उपाय is both idea and plan
            must.append(word)
    return must, [word for word in [*missed, *new] if word not in must]


# ---------- writing ----------


async def write(client: AsyncSarvamAI, language: str, must: list[str], maybe: list[str], model: str = WRITER) -> dict | None:
    """One story, or nothing if it does not have what we asked for."""
    known, crow = words(language), tales(language)["crow"]
    text = WRITE.format(
        language=screen_text(language)["english"],
        example="\n".join(crow.spoken(i, set()) for i in range(len(crow.lines))),
        heroes=" or ".join(random.sample(HEROES, 2)),
        must=", ".join(f"{known[english][0]} ({english})" for english in must),
        maybe=", ".join(known[english][0] for english in maybe[:16]) or "any",
    )
    with diary.timed("writer", must=must) as facts:
        reply = await client.chat.completions_v2(
            model=model, messages=[{"role": "user", "content": text}], response_format={"type": "json_object"}, temperature=0.8, max_tokens=700
        )
        facts["story"] = reply.choices[0].message.content
    try:
        said = json.loads(facts["story"])
        lines = [" ".join(line.split()) for line in said["lines"]]
        lines = [line for line in lines if not any(plain_words(line) == plain_words(known[w][0]) for w in [*must, *maybe])]  # a word is no line
        title, english = said["title"].strip(" .!।"), said["english"].strip()
    except (ValueError, KeyError, TypeError, AttributeError):
        return None
    if not 5 <= len(lines) <= 8 or not 0 < len(title) <= 40 or not 0 < len(english) <= 40:
        return None
    if any(LATIN.search(line.lower()) or set("{}|") & set(line) or not 2 <= len(line.split()) <= 14 for line in [f"{title} {title}", *lines]):
        return None
    if len({ord(c) >> 7 for c in "".join([title, *lines]) if c.isalpha()}) > 1:  # each script has its own 128 places, and one line had a letter from the next
        return None
    marked = mark(lines, language, must, maybe)
    return {"title": title, "english": english, "lines": marked} if marked else None


def find(lines: list[str], accepts: list[str], same=alike) -> tuple[int, int, int] | None:
    """Where the story first says one of these words: the line, and the first and last place in line.split()."""
    for i, line in enumerate(lines):
        said = [plain(word) for word in line.split()]
        for own in map(plain_words, accepts):
            for a, word in enumerate(said):
                if word == "".join(own):  # धीरे-धीरे is one word here and two on our list
                    return i, a, a + 1
                if len(said) - a >= len(own) and all(s and same(s, o) for s, o in zip(said[a:], own)):
                    return i, a, a + len(own)
    return None


def mark(lines: list[str], language: str, must: list[str], maybe: list[str]) -> list[str] | None:
    """Puts {जंगल|forest} where each word comes first, at most one in a line. Nothing if a word that must be there is not."""
    known, taken = words(language), {}
    for english in [*must, *maybe]:
        place = find(lines, known[english])
        if english not in must:  # we did not ask for it, so only the plain everyday word is sure to be meant
            first = find(lines, known[english][:1], str.__eq__)
            place = first if first and place and first[0] == place[0] else None  # छाते one line earlier would give छाता away
        if place and place[0] not in taken:
            taken[place[0]] = (*place[1:], english)
        elif english in must:
            return None
    out = list(lines)
    for i, (a, b, english) in taken.items():
        bits = lines[i].split()
        said = " ".join(bits[a:b])
        own = said.strip("।,!?.…\"'“”‘’")
        ours = next((w for w in known[english] if plain(w) == plain(own)), own)  # गलती is written ग़लती in our game
        out[i] = " ".join([*bits[:a], said.replace(own, f"{{{ours}|{english}}}"), *bits[b:]])
    return out


# ---------- judging ----------


async def judge(client: AsyncSarvamAI, language: str, story: dict, must: list[str], new: list[str]) -> float:
    """How good Prism finds the story, from 0 to 1. Words that mean something else here go back to being only words."""
    read = lambda line: SWAP.sub(lambda m: m[1], line)
    ask = {name: tuple(part.format(language=screen_text(language)["english"]) for part in parts) for name, parts in STORY.items()}
    swaps = {f"word{i}": (i, m[1], m[2]) for i, line in enumerate(story["lines"]) if (m := SWAP.search(line))}
    ask |= {name: tuple(part.format(line=read(story["lines"][i]), own=own, english=english) for part in WORD) for name, (i, own, english) in swaps.items()}
    with diary.timed("prism story", title=story["title"]) as facts:
        reply = await client.decisions.create(
            model="sarvam-prism",
            state={"title": story["title"], "story": "\n".join(map(read, story["lines"]))},
            questions={name: {"type": "noul", "instructions": q, "criteria": {"true": yes, "false": no}} for name, (q, yes, no) in ask.items()},
        )
        sure = facts["sure"] = {name: round(reply.answers[name].noul, 2) for name in ask}
    kept, fresh = 0, sum(english in new for english in must)
    for name, (i, own, english) in sorted(swaps.items(), key=lambda s: -sure[s[0]]):
        if english in must and sure[name] < MEANT["must"]:
            return 0.0
        if english not in must:
            if sure[name] < MEANT["maybe"] or kept == MOST - len(must):
                story["lines"][i] = read(story["lines"][i])
            else:
                kept += 1
                fresh += english in new
    asked = min(5, kept + len(must))
    return sure["sense"] * sure["language"] * sure["smile"] * (NEW[min(2, fresh)] if new else 1) * MANY[asked]


async def best(client: AsyncSarvamAI, language: str, missed: list[str], new: list[str], model: str = WRITER) -> dict | None:
    """The best of a few stories. If none is good, we ask once more, and then a fair one will do."""
    must, maybe = choose(language, missed, new)

    async def one() -> tuple[float, dict | None]:
        story = await write(client, language, must, maybe, model)
        return (await judge(client, language, story, must, new), story) if story else (0.0, None)

    found = [(0.0, None)]
    for _ in range(ROUNDS):
        done = await asyncio.gather(*(one() for _ in range(TRIES)), return_exceptions=True)
        for error in (d for d in done if isinstance(d, BaseException)):
            print(f"A story failed: {error!r}")
        found += [d for d in done if not isinstance(d, BaseException)]
        score, story = max(found, key=lambda d: d[0])
        if score >= GOOD:
            break
    return story if score >= FAIR else None


# ---------- telling ----------


def retell(language: str, lines: list[str], title: str = "", english: str = "", meaning: list[str] | None = None) -> Tale:
    """A story that is not in our files. We only judge words from our own lists, whatever the lines say."""
    known, accepts, pure = words(language), {}, {own for tale in tales(language).values() for own in tale.pure} | more(language)[1]
    for own, word in SWAP.findall("\n".join(lines)):
        if word in known and find([own], known[word]):
            accepts[word] = [own, *(w for w in known[word] if w != own)]  # the form that fits the line comes first
    return Tale("new", title, english, lines, accepts, {own for owns in accepts.values() for own in owns if own in pure}, meaning or [""] * len(lines))


async def in_english(client: AsyncSarvamAI, language: str, tale: Tale) -> list[str]:
    """The lines in English, with {forest} around the words Dadi says in English. Empty lines if that fails: the game works without."""
    said = [f"{i + 1}. {tale.spoken(i, set(tale.swaps(i)))}" for i in range(len(tale.lines))]  # without numbers, two lines can become one
    try:
        with diary.timed("translate") as facts:
            reply = await client.text.translate(
                input="\n".join(said), source_language_code=voice.CODES.get(language, language), target_language_code="en-IN", model="sarvam-translate:v1", mode="formal"
            )
            facts["english"] = reply.translated_text
    except Exception as error:  # the network and the SDK raise many kinds
        print(f"No English lines: {error!r}")
        return [""] * len(said)
    lines = dict(re.findall(r"^\s*(\d+)[.)]\s*(.+?)\s*$", facts["english"], re.M))
    lines = [lines.get(str(i + 1), "") for i in range(len(said))]
    for i in range(len(lines)):
        for english in tale.swaps(i):
            lines[i] = re.sub(rf"\b{re.escape(english).replace('our', 'ou?r')}\b", f"{{{english}}}", lines[i], count=1)
    return lines


async def tell(language: str, missed: list[str], new: list[str]) -> dict | None:
    client = sarvam()
    if not (story := await best(client, language, missed, new)):
        return None
    tale = retell(language, story["lines"], story["title"], story["english"])
    says = {"title-new": f"{tale.title}!"}
    for i in range(len(tale.lines)):
        says["-".join(["new", str(i + 1), *tale.swaps(i)]).replace(" ", "_")] = tale.spoken(i, set(tale.swaps(i)))
    meaning, *spoken = await asyncio.gather(in_english(client, language, tale), *(voice.say(language, "dadi", text) for text in says.values()))
    asked = {"again": [w for w in tale.accepts if w in missed], "fresh": [w for w in tale.accepts if w not in missed]}
    return tale.shown() | asked | {"meaning": meaning, "says": tale.lines, "voices": {name: b64encode(sound).decode() for name, sound in zip(says, spoken)}}


@router.post("/story")
async def new_story(missed: str = "", new: str = "", language: str = "hi-IN") -> dict:
    """English words with commas between them. Only words on our own lists count, so nobody can ask for anything else."""
    if language not in languages():
        raise HTTPException(404)
    known = words(language)
    before, others = ([w for w in dict.fromkeys(text.split(",")) if w in known] for text in (missed, new))
    others = [w for w in others if w not in before]
    if len(before) + len(others) < 2:
        raise HTTPException(400)
    try:
        story = await asyncio.wait_for(tell(language, before[:5], others), PATIENCE)
    except TimeoutError:
        story = None
    if not story:
        raise HTTPException(503, "Dadi could not think of a story.")
    return story
