"""A stand-in for Sarvam, so the whole path can be tested without a key.

It speaks the same messages as the real service. Instead of recognising the
audio, it follows a script that says which word is spoken when. A test can also
put words in the player's mouth with POST /say.
"""

from __future__ import annotations

import asyncio
import io
import json
import os
import wave
from array import array
from base64 import b64decode, b64encode
from pathlib import Path

from fastapi import FastAPI, WebSocket, WebSocketDisconnect

app = FastAPI()
FILE = os.environ.get("FAKE_SCRIPT")
SCRIPT = json.loads(Path(FILE).read_text("utf-8")) if FILE else []  # [{native, codemix, start, end}]
SAID: list[str] = []  # what the player says next
EXPECTED: list[str] = []  # the words the last session was told to expect
THINKING = 0.35  # seconds from the end of a piece to its final text
PACE = float(os.environ.get("FAKE_PACE", 0.06))  # seconds the voice takes for each letter


@app.websocket("/speech-to-text-realtime/ws")
async def realtime(ws: WebSocket, language_code: str, mode: str, endpointing: str = "vad", silence_duration_ms: str = "1000", keyterms: str = "[]"):
    await ws.accept()
    EXPECTED[:] = json.loads(keyterms)
    assert len(EXPECTED) <= 50
    if ws.headers.get("api-subscription-key") != "good-key":
        await ws.send_json({"event": "error", "code": "invalid_subscription_key", "is_fatal": True, "message": "Invalid key", "status_code": 401})
        return await ws.close(1003)
    assert mode == "codemix"
    if "refuse" in EXPECTED:
        await ws.send_json({"event": "error", "code": "invalid_request", "is_fatal": True, "message": "Bad keyterms", "status_code": 400})
        return await ws.close(1003)
    await ws.send_json({"event": "session.begin", "request_id": "fake"})
    now, began, piece, quiet, open_, jobs, saying = 0.0, None, 0, 0.0, endpointing == "vad", [], None

    def within(start: float, end: float) -> list[dict]:
        return [w for w in SCRIPT if start <= (w["start"] + w["end"]) / 2 < end]

    async def final(n: int, start: float, end: float) -> None:
        await asyncio.sleep(THINKING)
        words = within(start, end)
        await ws.send_json({"event": "transcript.final", "utterance_idx": n, "text": " ".join(w["codemix"] for w in words), "words": [{"text": w["codemix"], "start": w["start"], "end": w["end"]} for w in words]})

    async def repeat(n: int, text: str) -> None:
        await asyncio.sleep(THINKING)
        await ws.send_json({"event": "transcript.final", "utterance_idx": n, "text": text, "words": [{"text": w, "start": now, "end": now} for w in text.split()]})

    def close_piece() -> None:
        nonlocal piece, began, saying
        if saying:
            jobs.append(asyncio.create_task(repeat(piece, saying)))
            piece, saying, began = piece + 1, None, None
        if began is not None and within(began, now):
            jobs.append(asyncio.create_task(final(piece, began, now)))
            piece += 1
        began = None

    try:
        while True:
            message = json.loads(await ws.receive_text())
            match message["event"]:
                case "audio_input":
                    assert open_, "audio outside a piece of speech"
                    samples = array("h", b64decode(message["audio"]))
                    began = now if began is None else began
                    now += len(samples) / 16000
                    words = [w["native"] for w in within(began, now - 0.25)]
                    if words:
                        await ws.send_json({"event": "transcript.partial", "utterance_idx": piece, "text": " ".join(words)})
                    if SAID and not saying:
                        saying = SAID.pop(0)
                        await asyncio.sleep(0.25)
                        await ws.send_json({"event": "transcript.partial", "utterance_idx": piece, "text": saying})
                    level = (sum(x * x for x in samples) / len(samples)) ** 0.5
                    quiet = quiet + len(samples) / 16 if level < 150 else 0
                    if endpointing == "vad" and quiet >= float(silence_duration_ms):
                        close_piece()
                case "speech_start":
                    assert endpointing == "manual" and not open_
                    open_ = True
                case "speech_end":
                    assert endpointing == "manual" and open_
                    open_ = False
                    close_piece()
                case "flush":
                    assert endpointing == "manual" and open_
                    close_piece()
                case "end":
                    close_piece()
                    await asyncio.gather(*jobs)
                    await ws.send_json({"event": "session.end", "request_id": "fake", "audio_duration_s": now})
                    await ws.receive_text()  # like the real one, it waits for the client to close
    except WebSocketDisconnect:
        pass


@app.post("/say")
async def say(body: dict) -> list[str]:
    SCRIPT.clear()
    SAID.append(body["text"])
    return EXPECTED


@app.post("/v2/systemone")
async def prism(body: dict) -> dict:
    assert body["model"] == "sarvam-prism"
    pairs = json.loads((Path(__file__).parent.parent / "data" / "meanings-hi-IN.json").read_text("utf-8"))["same"]
    await asyncio.sleep(0.04)

    def sure(question: dict) -> float:
        assert question["type"] == "noul"
        own = question["instructions"].split("«")[1].split("»")[0]
        english = body["state"]["english_word"]
        return 0.93 if [english, own] in pairs or (english, own) == ("idea", "सूझबूझ") else 0.08

    answers = {name: {"type": "noul", "noul": sure(q)} for name, q in body["questions"].items()}
    return {"model": "sarvam-prism", "answers": answers, "usage": {"input_tokens": 90, "output_tokens": 0}}


@app.post("/v1/chat/completions")
async def chat(body: dict) -> dict:
    assert body["model"] == "sarvam-105b" and body["response_format"] == {"type": "json_object"}
    assert body["reasoning_effort"] is None, 'the real one refuses "none"'
    word = body["messages"][-1]["content"]
    answer = {"name": word == "zomato", "words": {"niece": ["भतीजी", "भांजी"]}.get(word, [])}
    await asyncio.sleep(0.3)
    message = {"role": "assistant", "content": json.dumps(answer, ensure_ascii=False)}
    return {"id": "fake", "object": "chat.completion", "created": 0, "model": "sarvam-105b", "choices": [{"index": 0, "finish_reason": "stop", "message": message}]}


@app.post("/text-to-speech")
async def speak(body: dict) -> dict:
    assert body["model"] == "bulbul:v4-flash"
    sound = io.BytesIO()
    with wave.open(sound, "wb") as file:
        file.setparams((1, 2, 24000, 0, "NONE", ""))
        file.writeframes(bytes(2 * int(24000 * PACE * len(body["text"]))))
    return {"request_id": "fake", "audios": [b64encode(sound.getvalue()).decode()]}
