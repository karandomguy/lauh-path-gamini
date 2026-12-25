"""The server keeps the API key, listens through Saaras and judges what it hears."""

from __future__ import annotations

import asyncio
import json
from collections.abc import Awaitable, Callable
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Response, WebSocket
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from . import diary, lab, voice
from .helpers import Helpers
from .line import LEFT, carry
from .quiz import Quiz
from .referee import Referee
from .saaras import DEFAULT, SETTINGS, Heard, Listener, listen
from .sarvam import SarvamError, sarvam
from .tale import languages, pack, screen_text, tales
from .words import OwnWords

ROOT = Path(__file__).parent.parent
OURS = "hi-IN"  # the language of the last level, where the player tells the story
LONGEST = 110  # seconds we listen to one level. The browser only sends sound while a word is waiting

load_dotenv(ROOT / ".env")
app = FastAPI(title="Lauh Path Gamini")
app.include_router(lab.router)


@app.exception_handler(SarvamError)
async def sarvam_error(_, error: SarvamError) -> JSONResponse:
    return JSONResponse({"detail": str(error)}, 502)


@app.get("/api/{language}.json")
def everything(language: str) -> dict:
    if language not in languages():
        raise HTTPException(404)
    return pack(language)


@app.get("/voice/{language}/{name}.mp3")
async def say(language: str, name: str) -> Response:
    if language not in languages() or name not in voice.script(language):
        raise HTTPException(404)
    return Response(await voice.speak(language, name), media_type="audio/mpeg", headers={"Cache-Control": "max-age=3600"})


@app.websocket("/ws/tale")
async def tale(browser: WebSocket, id: str, language: str = OURS) -> None:
    """One of Dadi's stories. We listen for the player's own words, and only while one is wanted."""
    story = tales(language).get(id) if language in languages() else None
    if not story:
        return await browser.close(4404)
    client = sarvam_or_none()
    quiz = Quiz(story, client, screen_text(language)["glue"])
    best_first = [own for rank in range(12) for accepts in story.accepts.values() for own in accepts[rank : rank + 1]]

    async def note(message: dict, ear: Listener) -> None:
        match message.get("type"):
            case "ask":
                quiz.ask(int(message["id"]), str(message["english"]))
                diary.write("ask", english=message["english"])
            case "lost":
                quiz.lost(int(message["id"]))
                diary.write("too late", id=message["id"])
        if not quiz.waiting:
            await ear.rest()

    await converse(browser, client, id, "answer", quiz, note, language, best_first)


@app.websocket("/ws/ride")
async def ride(browser: WebSocket) -> None:
    """The last level. The player talks freely, and each English word cracks the track."""
    client = sarvam_or_none()
    referee = Referee(OURS, OwnWords(OURS), client)

    async def note(message: dict, _: Listener) -> None:
        if message.get("type") == "lost":
            referee.lost(int(message["id"]))

    await converse(browser, client, "yours", DEFAULT, referee, note, OURS, summary=referee.summary)


def sarvam_or_none():
    try:
        return sarvam()
    except SarvamError:
        return None


async def converse(
    browser: WebSocket,
    client,
    name: str,
    setting: str,
    judge: Helpers,
    on_note: Callable[[dict, Listener], Awaitable[None]],
    language: str,
    expect: list[str] = (),
    summary: Callable[[], dict] = dict,
) -> None:
    """Carry the voice in and the judge's news out, until the browser says stop."""
    await browser.accept()

    async def news() -> None:
        while True:
            event = await judge.events.get()
            await browser.send_json(event)
            judge.events.task_done()
            match event["type"]:
                case "partial":
                    pass
                case "final":
                    diary.write("heard", text=" ".join(word["text"] for word in event["words"]))
                case "heard":
                    if event["final"]:
                        diary.write("heard", text=event["text"])
                case what:
                    diary.write(what, **{k: event[k] for k in ("id", "english", "hint", "own", "text") if event.get(k) not in (None, "")})

    async def hear(heard: Heard) -> None:
        judge.hear(heard)

    try:
        async with listen(client or sarvam(), language, SETTINGS[setting], expect) as ear:
            await browser.send_json({"type": "ready"})
            diary.write("level", name=name, language=language)
            telling = asyncio.create_task(news())
            try:
                await carry(browser, ear, LONGEST, hear, lambda text: on_note(json.loads(text), ear))
                await asyncio.wait({asyncio.create_task(judge.events.join()), telling}, timeout=2, return_when=asyncio.FIRST_COMPLETED)
            finally:
                telling.cancel()
        diary.write("done", **summary(), billed=ear.billed)
        await browser.send_json({"type": "done", **summary()})
    except SarvamError as error:
        diary.write("trouble", error=str(error))
        await browser.send_json({"type": "error", "message": str(error)})
    except LEFT:
        return
    await browser.close()


class Fresh(StaticFiles):
    """Browsers must ask again every time, so an edit always shows up."""

    def file_response(self, *args, **kwargs):
        response = super().file_response(*args, **kwargs)
        response.headers["Cache-Control"] = "no-cache"
        return response


app.mount("/", Fresh(directory=ROOT / "web", html=True))
