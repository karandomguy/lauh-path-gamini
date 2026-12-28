"""The whole game on your own computer. The server keeps the API key and speaks and listens through Sarvam."""

from __future__ import annotations

from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Response
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from . import game, lab, story, voice, yours
from .sarvam import SarvamError
from .tale import languages, pack

ROOT = Path(__file__).parent.parent

load_dotenv(ROOT / ".env")
app = FastAPI(title="Lauh Path Gamini")
app.include_router(game.router)
app.include_router(story.router)
app.include_router(yours.router)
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


class Fresh(StaticFiles):
    """Browsers must ask again every time, so an edit always shows up."""

    def file_response(self, *args, **kwargs):
        response = super().file_response(*args, **kwargs)
        response.headers["Cache-Control"] = "no-cache"
        return response


app.mount("/", Fresh(directory=ROOT / "web", html=True))
