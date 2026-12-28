"""Everything the game says out loud, spoken by Sarvam's Bulbul v4 Flash.

The game asks for a line by its name, such as "lion-1-forest", and only lines
written in this project have names. So nobody can use our key to read out other
text. Each line is spoken once and then kept.

Run `python -m server.voice` to record every line before a demo.
"""

from __future__ import annotations

import asyncio
from base64 import b64decode
from functools import cache
from itertools import combinations
from pathlib import Path

import httpx
from sarvamai.core.api_error import ApiError

from . import diary
from .sarvam import SarvamError, sarvam
from .tale import languages, screen_text, tales, words

READY = Path(__file__).parent.parent / "web" / "voice"  # recorded lines that ship with the game
CAST = {
    # A slow, slightly rough voice that is at home in both Hindi and English
    "dadi": {"speaker": "shalini_enhi_companion", "pace": 1.0},
    "announcer": {"speaker": "simran_hi_news_breaking", "pace": 1.05},
}
CODES = {"or-IN": "od-IN"}  # Sarvam's name for Odia


@cache
def script(language: str) -> dict[str, tuple[str, str]]:
    """Every line the game can say: its name, who says it and the text."""
    text = screen_text(language)
    lines = {f"praise-{i}": ("dadi", praise) for i, praise in enumerate(text["praise"], 1)}
    lines |= {"pure": ("dadi", text["pureVoice"]), "first": ("dadi", text["firstDone"]), "shock": ("dadi", text["shock"][0])}
    lines |= {f"gone-{who}": ("announcer", fell) for who, fell in text["fell"].items()}
    for tale in tales(language).values():
        lines[f"title-{tale.id}"] = ("dadi", f"{tale.title}!")
        for i in range(len(tale.lines)):
            swaps = tale.swaps(i)
            for count in range(len(swaps) + 1):
                for chosen in combinations(swaps, count):
                    lines["-".join([tale.id, str(i + 1), *chosen]).replace(" ", "_")] = ("dadi", tale.spoken(i, set(chosen)))
    for english, own in words(language).items():
        lines[f"means-{english}".replace(" ", "_")] = ("announcer", f"{english} {text['means']} {own[0]}।")
    return lines


busy = asyncio.Semaphore(4)
speaking: dict[tuple[str, str], asyncio.Task[bytes]] = {}


async def speak(language: str, name: str) -> bytes:
    """The line as MP3. Two players who ask at once share one request."""
    for folder in (READY, diary.RECORDINGS / "voice"):
        if (file := folder / language / f"{name}.mp3").exists():
            return file.read_bytes()
    line = (language, name)
    if line not in speaking:
        speaking[line] = asyncio.create_task(record(language, name))
        speaking[line].add_done_callback(lambda _: speaking.pop(line, None))
    return await asyncio.shield(speaking[line])


async def say(language: str, who: str, text: str) -> bytes:
    try:
        async with busy:
            with diary.timed("bulbul", language=language, text=text):
                reply = await sarvam().text_to_speech.convert(
                    text=text, language_code=CODES.get(language, language), model="bulbul:v4-flash", output_audio_codec="mp3", **CAST[who]
                )
    except (ApiError, httpx.HTTPError) as error:
        # The game shows the words anyway, so a missing voice is no reason to stop.
        raise SarvamError(f"No voice for {language} {text}: {getattr(error, 'body', None) or error!r}") from error
    return b64decode(reply.audios[0])


async def record(language: str, name: str) -> bytes:
    sound = await say(language, *script(language)[name])
    folder = diary.RECORDINGS / "voice" / language
    folder.mkdir(parents=True, exist_ok=True)
    (folder / f"{name}.mp3").write_bytes(sound)
    return sound


async def record_all() -> None:
    from dotenv import load_dotenv

    load_dotenv(Path(__file__).parent.parent / ".env")
    for language in languages():
        lines = script(language)
        for rest in (20, 40, 60, 0):  # seconds. Sarvam only takes so many lines in a minute
            done = await asyncio.gather(*(speak(language, name) for name in lines), return_exceptions=True)
            failed = [error for error in done if isinstance(error, BaseException)]
            if not failed or not rest:
                break
            print(f"{screen_text(language)['english']}: {len(failed)} lines to go. Waiting {rest} seconds.")
            await asyncio.sleep(rest)
        print(f"{screen_text(language)['english']}: {len(done) - len(failed)} of {len(lines)} lines are ready.", *failed, sep="\n")


if __name__ == "__main__":
    asyncio.run(record_all())
