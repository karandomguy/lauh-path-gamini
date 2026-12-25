"""Carries one player's voice from the browser to Saaras, and the text back."""

from __future__ import annotations

import asyncio
from collections.abc import Awaitable, Callable

from fastapi import WebSocket, WebSocketDisconnect

from .saaras import BYTES_PER_SECOND, Heard, Listener


async def carry(
    browser: WebSocket,
    ear: Listener,
    longest: float,
    on_text: Callable[[Heard], Awaitable[None]],
    on_note: Callable[[str], Awaitable[None]] | None = None,
) -> bytes:
    """Run until the browser says stop or leaves. Returns the whole recording.

    A forgotten tab must not spend credits, so we listen for `longest` seconds at
    most. If the browser says "go", they are counted from that moment.
    """
    audio = bytearray()

    async def voice() -> None:
        ends = longest * BYTES_PER_SECOND
        while len(audio) < ends:
            message = await browser.receive()
            if message["type"] == "websocket.disconnect" or message.get("text") == "stop":
                break
            if pcm := message.get("bytes"):
                audio.extend(pcm)
                await ear.hear(pcm)
            elif message.get("text") == "go":
                ends = len(audio) + longest * BYTES_PER_SECOND
            elif (note := message.get("text")) and on_note:
                await on_note(note)
        await ear.finish()

    async def text() -> None:
        async for heard in ear.results():
            await on_text(heard)

    await together(voice(), text())
    return bytes(audio)


async def together(voice, text) -> None:
    """Run both until the text ends. If either fails, stop the other."""
    speaking, reading = asyncio.create_task(voice), asyncio.create_task(text)
    try:
        await asyncio.wait({speaking, reading}, return_when=asyncio.FIRST_COMPLETED)
        if not reading.done():
            speaking.result()  # raises if the voice side failed
            await asyncio.wait({reading}, timeout=15)
        if reading.done():
            reading.result()
    finally:
        speaking.cancel()
        reading.cancel()


LEFT = (WebSocketDisconnect, RuntimeError)  # what sending raises once the browser has gone
