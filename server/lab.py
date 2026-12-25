"""The track test: is codemix good enough to run a train on?

It keeps each take on this computer, scores it, and can play the same take to
Saaras again with other settings.
"""

from __future__ import annotations

import asyncio
import json
import os
import time
import uuid
import wave
from collections.abc import AsyncIterator
from pathlib import Path

from fastapi import APIRouter, HTTPException, WebSocket
from pydantic import BaseModel

from .diary import RECORDINGS
from .english import Spotter
from .line import LEFT, carry, together
from .meaning import same_meaning
from .saaras import BYTES_PER_SECOND, DEFAULT, RATE, SETTINGS, Heard, Listener, listen
from .sarvam import SarvamError, sarvam
from .score import Said, read_truth, score

ROOT = Path(__file__).parent.parent
LONGEST = 180  # seconds

router = APIRouter()


class Judge:
    """Turns what Saaras heard into words with a verdict and a delay."""

    def __init__(self, language: str, ear: Listener):
        self.spot, self.ear = Spotter(language), ear
        self.early: dict[tuple[int, str], float] = {}  # when partial text first gave a word away
        self.words: list[dict] = []

    def __call__(self, heard: Heard) -> dict:
        now, out = time.monotonic(), []
        for word in heard.words:
            english = self.spot(word.text)
            delay = final_delay = None
            if english and not heard.final:
                self.early.setdefault((heard.piece, english.word), now)
            if english and heard.final and word.end is not None:
                spoken, seen = self.ear.spoken_at(word.end), self.early.get((heard.piece, english.word), now)
                delay, final_delay = round(max(0.0, seen - spoken), 2), round(max(0.0, now - spoken), 2)
            out.append(
                {
                    "text": word.text,
                    "english": english.word if english else None,
                    "by": english.by if english else None,
                    "start": word.start,
                    "delay": delay,  # until the first sign of it, partial or final
                    "final_delay": final_delay,
                }
            )
        if heard.final:
            self.words += out
        return {"type": "final" if heard.final else "partial", "piece": heard.piece, "words": out}


@router.websocket("/ws/talk")
async def talk(browser: WebSocket, language: str = "hi-IN", setting: str = DEFAULT) -> None:
    """The browser sends 16 kHz mono PCM and gets judged words back."""
    await browser.accept()
    try:
        async with listen(sarvam(), language, SETTINGS[setting]) as ear:
            judge = Judge(language, ear)
            await browser.send_json({"type": "ready"})

            async def hear(heard: Heard) -> None:
                await browser.send_json(judge(heard))

            audio = await carry(browser, ear, LONGEST, hear)
        take, seconds = uuid.uuid4().hex[:8], len(audio) / BYTES_PER_SECOND
        keep(take, audio)
        note(take, {"language": language, "setting": setting, "seconds": seconds, "words": judge.words})
        await browser.send_json({"type": "done", "take": take, "seconds": seconds, "words": judge.words})
    except SarvamError as error:
        await browser.send_json({"type": "error", "message": str(error)})
    except LEFT:
        return
    await browser.close()


def keep(take: str, audio: bytes) -> None:
    RECORDINGS.mkdir(exist_ok=True)
    with wave.open(str(RECORDINGS / f"{take}.wav"), "wb") as file:
        file.setparams((1, 2, RATE, 0, "NONE", ""))
        file.writeframes(audio)


def note(name: str, facts: dict) -> None:
    RECORDINGS.mkdir(exist_ok=True)
    (RECORDINGS / f"{name}.json").write_text(json.dumps(facts, ensure_ascii=False, indent=1), "utf-8")


def load(take: str) -> dict:
    file = RECORDINGS / f"{take}.json"
    if not take.isalnum() or not file.exists():
        raise HTTPException(404, "That recording is not on this computer.")
    return json.loads(file.read_text("utf-8"))


class Marked(BaseModel):
    text: str
    english: bool


class Take(BaseModel):
    take: str
    sentences: int | None = None  # how many of the test sentences were read
    words: list[Marked] | None = None  # or the words after the speaker corrected them


def truth(request: Take, language: str) -> list[Said]:
    if request.words is not None:
        return [Said(w.text, w.english) for w in request.words]
    return read_truth(sentences(language)[: request.sentences])


def sentences(language: str) -> list[str]:
    file = ROOT / "data" / f"read-{language}.json"
    return json.loads(file.read_text("utf-8")) if file.exists() else []


@router.get("/api/test")
def test_material(language: str = "hi-IN") -> dict:
    return {"sentences": sentences(language), "key": bool(os.environ.get("SARVAM_API_KEY"))}


@router.post("/api/score")
def score_take(request: Take) -> dict:
    facts = load(request.take)
    result = score(truth(request, facts["language"]), facts["words"], facts["seconds"], Spotter(facts["language"]))
    note(request.take, {**facts, "said": request.model_dump(exclude={"take"}), "result": result})
    return result


@router.post("/api/compare")
async def compare(request: Take) -> list[dict]:
    """Play the same recording to Saaras with every setting, all at once."""
    facts = load(request.take)
    said, spot = truth(request, facts["language"]), Spotter(facts["language"])
    with wave.open(str(RECORDINGS / f"{request.take}.wav")) as file:
        audio = file.readframes(file.getnframes())

    async def replay(name: str) -> dict:
        try:
            async with listen(sarvam(), facts["language"], SETTINGS[name]) as ear:
                judge = Judge(facts["language"], ear)

                async def voice() -> None:
                    async for pcm in in_real_time(audio):
                        await ear.hear(pcm)
                    await ear.finish()

                async def text() -> None:
                    async for heard in ear.results():
                        judge(heard)

                await together(voice(), text())
            return {"setting": name, **score(said, judge.words, facts["seconds"], spot)}
        except SarvamError as error:
            return {"setting": name, "error": str(error)}

    results = await asyncio.gather(*(replay(name) for name in SETTINGS))
    note(request.take, {**facts, "settings": results})
    return results


async def in_real_time(audio: bytes) -> AsyncIterator[bytes]:
    size, began = BYTES_PER_SECOND // 10, time.monotonic()
    for i in range(0, len(audio), size):
        await asyncio.sleep(max(0.0, began + i / BYTES_PER_SECOND - time.monotonic()))
        yield audio[i : i + size]


@router.post("/api/meanings")
async def check_meanings(language: str = "hi-IN") -> dict:
    """Give Prism pairs with known answers, and time it."""
    pairs = json.loads((ROOT / "data" / f"meanings-{language}.json").read_text("utf-8"))
    client, queue = sarvam(), asyncio.Semaphore(4)

    async def ask(english: str, own: str, same: bool) -> dict:
        async with queue:
            began = time.monotonic()
            sure = (await same_meaning(client, english, [own]))[own]
            return {"english": english, "own": own, "same": same, "sure": round(sure, 2), "took": round(time.monotonic() - began, 2)}

    try:
        answers = await asyncio.gather(*(ask(*pair, kind == "same") for kind in pairs for pair in pairs[kind]))
    except Exception as error:  # the SDK raises many kinds, and all of them mean "tell the developer"
        raise HTTPException(502, f"Prism did not answer: {error}") from error
    timed = sorted(a["took"] for a in answers if a["took"] > 0.005)
    result = {
        "right": sum((a["sure"] >= 0.5) == a["same"] for a in answers),
        "asked": len(answers),
        "typical": timed[len(timed) // 2] if timed else None,
        "wrong": [a for a in answers if (a["sure"] >= 0.5) != a["same"]],
    }
    note(f"meanings-{language}", {**result, "answers": answers})
    return result
