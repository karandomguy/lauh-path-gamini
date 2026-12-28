"""You, telling the whole story.

In one ride you say a dozen words, one at a time. That is enough for Sarvam to learn
a voice. So when the ride is over, you hear yourself tell the whole story, with every
word right. The browser sends your words here once, after the last one. We write them to
no file, and we do not save the voice: it comes with the request and is gone after it.
"""

from __future__ import annotations

import asyncio
import io
import wave
from base64 import b64decode

import httpx
from fastapi import APIRouter, HTTPException, Request, Response
from sarvamai.core import ApiError

from . import diary
from .saaras import BYTES_PER_SECOND
from .sarvam import sarvam
from .story import unseal
from .tale import SWAP, languages, tales
from .voice import CODES

SHORTEST, LONGEST = 3, 15  # seconds of your voice. Sarvam takes 15 at most
LARGEST = LONGEST * BYTES_PER_SECOND + 1000  # bytes
PATIENCE = 15  # seconds

router = APIRouter()


def whole(language: str, tale: str, same: str) -> str:
    """The story with every word in its own language. Only ours, because nobody should put other words in your mouth."""
    if same:
        lines = (unseal(language, same) or {}).get("lines")
    else:
        lines = tales(language)[tale].lines if tale in tales(language) else None
    if not lines:
        raise HTTPException(404)
    return " ".join(SWAP.sub(lambda m: m[1], line) for line in lines)


async def spoken_words(request: Request) -> bytes:
    """The recording, if it is one and not too long."""
    sound = b""
    async for piece in request.stream():
        sound += piece
        if len(sound) > LARGEST:
            raise HTTPException(413)
    try:
        with wave.open(io.BytesIO(sound)) as recording:
            seconds = recording.getnframes() / recording.getframerate()
    except (wave.Error, EOFError, ZeroDivisionError) as error:
        raise HTTPException(400) from error
    if not SHORTEST <= seconds <= LONGEST:
        raise HTTPException(400)
    return sound


@router.post("/yours")
async def yours(request: Request, language: str = "hi-IN", tale: str = "", same: str = "") -> Response:
    if language not in languages():
        raise HTTPException(404)
    text, words = whole(language, tale, same), await spoken_words(request)
    try:
        with diary.timed("your voice", language=language, letters=len(text), bytes=len(words)):
            reply = await asyncio.wait_for(
                sarvam().voice_cloning.convert(
                    text=text, ref_audio=("words.wav", words, "audio/wav"), language_code=CODES.get(language, language), output_audio_codec="mp3"
                ),
                PATIENCE,
            )
    except (ApiError, httpx.HTTPError, TimeoutError) as error:
        raise HTTPException(503, "Not today.") from error
    return Response(b64decode(reply.audio_b64), media_type="audio/mpeg")
