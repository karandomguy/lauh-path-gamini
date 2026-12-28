"""One game by voice: the player's words go in, and the judge's news comes out."""

from __future__ import annotations

import asyncio
import json
from collections.abc import Awaitable, Callable

from fastapi import APIRouter, WebSocket

from . import diary
from .helpers import Helpers
from .line import LEFT, carry
from .quiz import Quiz
from .saaras import SETTINGS, Heard, Listener, listen
from .sarvam import SarvamError, sarvam
from .story import retell
from .tale import languages, tales
from .tale import words as every_word

LONGEST = 110  # seconds we listen to one level. The browser only sends sound while a word is waiting

router = APIRouter()


@router.websocket("/ws/tale")
async def tale(browser: WebSocket, id: str, language: str = "hi-IN", words: str = "", also: str = "") -> None:
    """One of Dadi's stories. We listen for the player's own words, and only while one is wanted.

    We keep no new stories. The browser has its own, so it tells us which words to expect, and then the lines.
    `also` are words from the stories before, because the aliens may ask for them in the middle of this one."""
    known = every_word(language) if language in languages() else {}
    if id == "new":
        story = retell(language, [f"{{{known[w][0]}|{w}}}" for w in words.split(",")[:8] if w in known]) if known else None
    else:
        story = tales(language).get(id) if known else None
    if not story or not story.accepts:
        return await browser.close(4404)
    client = sarvam_or_none()
    quiz = Quiz(story, client, language)
    listed = [*story.accepts.values(), *(known[w] for w in also.split(",")[:16] if w in known and w not in story.accepts)]
    best_first = [own for rank in range(12) for accepts in listed for own in accepts[rank : rank + 1]]

    async def note(message: dict, ear: Listener) -> None:
        match message.get("type"):
            case "story" if id == "new":
                quiz.tale = retell(language, [str(line)[:200] for line in message.get("lines", [])[:8]])
            case "ask":
                quiz.ask(int(message["id"]), str(message["english"]))
                diary.write("ask", english=message["english"])
            case "aliens":
                quiz.aliens({int(w["id"]): str(w["english"]) for w in message.get("words", [])[:4]})
                diary.write("aliens", words=", ".join(q.english for q in quiz.waiting.values()))
            case "lost":
                quiz.lost(int(message["id"]))
                diary.write("too late", id=message["id"])
        if not quiz.waiting:
            await ear.rest()

    await converse(browser, client, id, quiz, note, language, best_first)


def sarvam_or_none():
    try:
        return sarvam()
    except SarvamError:
        return None


async def converse(
    browser: WebSocket,
    client,
    name: str,
    judge: Helpers,
    on_note: Callable[[dict, Listener], Awaitable[None]],
    language: str,
    expect: list[str],
) -> None:
    """Carry the voice in and the judge's news out, until the browser says stop."""
    await browser.accept()

    async def news() -> None:
        while True:
            event = await judge.events.get()
            await browser.send_json(event)
            judge.events.task_done()
            match event["type"]:
                case "heard":
                    if event["final"]:
                        diary.write("heard", text=event["text"])
                case what:
                    diary.write(what, **{k: event[k] for k in ("id", "english", "own", "text", "means") if event.get(k) not in (None, "")})

    async def hear(heard: Heard) -> None:
        judge.hear(heard)

    try:
        async with listen(client or sarvam(), language, SETTINGS["answer"], expect) as ear:
            await browser.send_json({"type": "ready"})
            diary.write("level", name=name, language=language)
            telling = asyncio.create_task(news())
            try:
                await carry(browser, ear, LONGEST, hear, lambda text: on_note(json.loads(text), ear))
                await asyncio.wait({asyncio.create_task(judge.events.join()), telling}, timeout=2, return_when=asyncio.FIRST_COMPLETED)
            finally:
                telling.cancel()
        diary.write("done", billed=ear.billed)
        await browser.send_json({"type": "done"})
    except SarvamError as error:
        diary.write("trouble", error=str(error))
        await browser.send_json({"type": "error", "message": str(error)})
    except LEFT:
        return
    await browser.close()
