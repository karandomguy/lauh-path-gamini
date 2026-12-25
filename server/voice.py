"""Everything the game says out loud, spoken by Sarvam's Bulbul v4 Flash.

The game asks for a line by its name, such as "lion-1-forest", and only lines
written in this project have names. So nobody can use our key to read out other
text. Each line is spoken once and then kept.

Run `python -m server.voice` to record every line before a demo.
"""

from __future__ import annotations

import asyncio
from base64 import b64decode
from itertools import combinations
from pathlib import Path

import httpx
from sarvamai.core.api_error import ApiError

from . import diary
from .sarvam import SarvamError, sarvam
from .tale import tales

READY = Path(__file__).parent.parent / "web" / "voice"  # recorded lines that ship with the game
CAST = {
    # A slow, slightly rough voice that is at home in both Hindi and English
    "dadi": {"speaker": "shalini_enhi_companion", "pace": 1.0},
    "announcer": {"speaker": "simran_hi_news_breaking", "pace": 1.05},
}
SAYINGS = {
    "praise-1": ("dadi", "शाबाश!"),
    "praise-2": ("dadi", "वाह!"),
    "praise-3": ("dadi", "बहुत ख़ूब!"),
    "praise-4": ("dadi", "क्या बात है!"),
    "praise-5": ("dadi", "जीते रहो!"),
    "pure": ("dadi", "अरे वाह! इतनी शुद्ध हिंदी!"),
    "first": ("dadi", "शाबाश! बस, यही खेल है।"),
    "yours": ("dadi", "मेरी कहानी ख़त्म। अब कहानी तुम सुनाओ!"),
    "gone-sharma": ("announcer", "शर्मा जी गाड़ी से गिर गए हैं।"),
    "gone-papa": ("announcer", "पापा गाड़ी से गिर गए हैं।"),
    "gone-chintu": ("announcer", "चिंटू गाड़ी से गिर गया है।"),
    "gone-mummy": ("announcer", "मम्मी गाड़ी से गिर गई हैं।"),
}


def script(language: str = "hi-IN") -> dict[str, tuple[str, str]]:
    """Every line the game can say: its name, who says it and the text."""
    lines = dict(SAYINGS)
    for tale in tales(language).values():
        lines[f"title-{tale.id}"] = ("dadi", f"{tale.title}!")
        for i in range(len(tale.lines)):
            swaps = tale.swaps(i)
            for count in range(len(swaps) + 1):
                for chosen in combinations(swaps, count):
                    lines["-".join([tale.id, str(i + 1), *chosen]).replace(" ", "_")] = ("dadi", tale.spoken(i, set(chosen)))
        for english, own in tale.accepts.items():
            lines[f"means-{english}".replace(" ", "_")] = ("announcer", f"{english} यानी {own[0]}।")
    return lines


SCRIPT = script()
busy = asyncio.Semaphore(4)
speaking: dict[str, asyncio.Task[bytes]] = {}


async def speak(name: str) -> bytes:
    """The line as MP3. Two players who ask at once share one request."""
    for folder in (READY, diary.RECORDINGS / "voice"):
        if (file := folder / f"{name}.mp3").exists():
            return file.read_bytes()
    if name not in speaking:
        speaking[name] = asyncio.create_task(record(name))
        speaking[name].add_done_callback(lambda _: speaking.pop(name, None))
    return await asyncio.shield(speaking[name])


async def record(name: str) -> bytes:
    who, text = SCRIPT[name]
    try:
        async with busy:
            with diary.timed("bulbul", line=name):
                reply = await sarvam().text_to_speech.convert(
                    text=text, language_code="hi-IN", model="bulbul:v4-flash", output_audio_codec="mp3", **CAST[who]
                )
    except (ApiError, httpx.HTTPError) as error:
        # The game shows the words anyway, so a missing voice is no reason to stop.
        raise SarvamError(f"No voice for {name}: {getattr(error, 'body', None) or error!r}") from error
    sound = b64decode(reply.audios[0])
    folder = diary.RECORDINGS / "voice"
    folder.mkdir(parents=True, exist_ok=True)
    (folder / f"{name}.mp3").write_bytes(sound)
    return sound


async def record_all() -> None:
    from dotenv import load_dotenv

    load_dotenv(Path(__file__).parent.parent / ".env")
    done = await asyncio.gather(*(speak(name) for name in SCRIPT), return_exceptions=True)
    failed = {name: error for name, error in zip(SCRIPT, done) if isinstance(error, BaseException)}
    print(f"{len(done) - len(failed)} of {len(SCRIPT)} lines are ready.", *(f"{name}: {error}" for name, error in failed.items()), sep="\n")


if __name__ == "__main__":
    asyncio.run(record_all())
