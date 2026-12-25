"""Live speech recognition with Sarvam's Saaras v4.

Saaras sends two kinds of text. Partial text arrives while you are still
speaking, always in the language's own script. Final text arrives when a piece
of speech ends, and in codemix mode it writes English words in Latin letters:
"मेरा phone number है".

The game needs finals every second or two, but a player who is trying not to
stop talking gives it no long pauses. So we end each piece ourselves, at the
first small dip in the voice.
"""

from __future__ import annotations

import asyncio
import json
import time
from array import array
from base64 import b64encode
from bisect import bisect_left
from collections.abc import AsyncIterator
from contextlib import AsyncExitStack, asynccontextmanager
from dataclasses import dataclass, field

from sarvamai import (
    AsyncSarvamAI,
    RealtimeAudioInput,
    RealtimeEnd,
    RealtimeError,
    RealtimeFlush,
    RealtimeSessionBegin,
    RealtimeSessionEnd,
    RealtimeSpeechEnd,
    RealtimeSpeechStart,
    RealtimeTranscriptFinal,
    RealtimeTranscriptPartial,
)
from sarvamai.core.api_error import ApiError
from websockets.exceptions import ConnectionClosed

from . import diary
from .sarvam import SarvamError

RATE = 16_000
BYTES_PER_SECOND = RATE * 2  # 16-bit mono


@dataclass(frozen=True)
class Setting:
    """One way to split speech into pieces."""

    how: str  # "turns" and "flush" cut at dips we find, "pause" leaves it to Saaras
    least: float = 1.0  # seconds of speech before a cut is allowed
    most: float = 2.5  # cut here even without a dip
    dip: float = 0.12  # seconds of quiet that make a dip
    pause_ms: int = 300


SETTINGS = {
    "quick": Setting("turns", least=0.8, most=1.8),
    "steady": Setting("turns", least=1.4, most=2.8),
    "flush": Setting("flush", least=1.4, most=2.8),
    "answer": Setting("turns", least=0.45, most=3.0, dip=0.28),  # one word, then quiet
    "pause-250": Setting("pause", pause_ms=250),
    "pause-500": Setting("pause", pause_ms=500),
}
DEFAULT = "steady"


@dataclass
class Word:
    text: str
    start: float | None = None  # seconds from the start of the audio
    end: float | None = None


@dataclass
class Heard:
    final: bool
    piece: int
    words: list[Word]


class Cutter:
    """Finds small dips in the voice."""

    FRAME = RATE // 50  # 20 ms

    def __init__(self, setting: Setting):
        self.least, self.most, self.dip = setting.least * 50, setting.most * 50, setting.dip * 50
        self.loudest = 500.0
        self.age = self.quiet = 0

    def feed(self, pcm: bytes) -> bool:
        """True when the piece should end after this audio."""
        samples, cut = array("h", pcm[: len(pcm) // 2 * 2]), False
        for i in range(0, len(samples) - self.FRAME + 1, self.FRAME):
            frame = samples[i : i + self.FRAME]
            level = (sum(x * x for x in frame) / self.FRAME) ** 0.5
            self.loudest = max(level, self.loudest * 0.997, 500.0)
            self.quiet = self.quiet + 1 if level < self.loudest * 0.12 else 0
            if self.age or not self.quiet:  # a piece starts with the first sound
                self.age += 1
            cut = cut or (self.age >= self.least and self.quiet >= self.dip) or self.age >= self.most
        if cut:
            self.age = 0
        return cut


@dataclass
class Listener:
    socket: object
    setting: Setting
    billed: float | None = None
    _open: bool = False
    _sent: list[float] = field(default_factory=list)  # audio seconds after each send
    _when: list[float] = field(default_factory=list)  # and the clock at that moment

    def __post_init__(self):
        self._cutter = Cutter(self.setting) if self.setting.how != "pause" else None

    async def begin(self) -> None:
        """Wait until Saaras accepts us, so a bad key shows up before the microphone opens."""
        try:
            first = await asyncio.wait_for(self.socket.recv(), 10)
        except ConnectionClosed as closed:
            raise refused(closed) from closed
        except asyncio.TimeoutError as error:
            raise SarvamError("Sarvam did not answer. Try again in a moment.") from error
        if not isinstance(first, RealtimeSessionBegin):
            raise SarvamError(f"Sarvam said no: {getattr(first, 'message', first)}")

    async def hear(self, pcm: bytes) -> None:
        if self._cutter and not self._open:
            await self.socket.send_realtime_speech_start(RealtimeSpeechStart())
            self._open = True
        await self.socket.send_realtime_audio_input(RealtimeAudioInput(audio=b64encode(pcm).decode()))
        self._sent.append((self._sent[-1] if self._sent else 0) + len(pcm) / BYTES_PER_SECOND)
        self._when.append(time.monotonic())
        if self._cutter and self._cutter.feed(pcm):
            if self.setting.how == "flush":
                await self.socket.send_realtime_flush(RealtimeFlush())
            else:
                await self.socket.send_realtime_speech_end(RealtimeSpeechEnd())
                self._open = False

    async def rest(self) -> None:
        """End the piece now. Saaras waits up to a minute for the next sound, and silence costs nothing."""
        if self._open:
            await self.socket.send_realtime_speech_end(RealtimeSpeechEnd())
            self._open = False
            self._cutter = Cutter(self.setting)

    async def finish(self) -> None:
        await self.rest()
        await self.socket.send_realtime_end(RealtimeEnd())

    def spoken_at(self, second: float) -> float:
        """The clock time at which this moment of the audio reached us."""
        return self._when[min(bisect_left(self._sent, second), len(self._when) - 1)]

    async def results(self) -> AsyncIterator[Heard]:
        try:
            async for message in self.socket:
                if isinstance(message, RealtimeTranscriptPartial):
                    yield Heard(False, message.utterance_idx, [Word(w) for w in message.text.split()])
                elif isinstance(message, RealtimeTranscriptFinal):
                    timed = [Word(w.text, w.start, w.end) for w in message.words or [] if w.text]
                    yield Heard(True, message.utterance_idx, timed or [Word(w) for w in message.text.split()])
                elif isinstance(message, RealtimeError) and message.is_fatal:
                    raise SarvamError(f"Sarvam stopped: {message.message} ({message.code})")
                elif isinstance(message, RealtimeSessionEnd):
                    self.billed = message.audio_duration_s
                    return
        except ConnectionClosed as closed:
            raise refused(closed) from closed


def refused(closed: ConnectionClosed) -> SarvamError:
    code, reason = (closed.rcvd.code, closed.rcvd.reason) if closed.rcvd else ("no code", "")
    if code == 1003:
        return SarvamError("Sarvam refused. Check the API key and your credits.")
    return SarvamError(f"Sarvam closed the line: {code} {reason}")


@asynccontextmanager
async def listen(client: AsyncSarvamAI, language: str, setting: Setting, expect: list[str] = ()) -> AsyncIterator[Listener]:
    """`expect` holds words we hope to hear. Saaras leans towards them when it is unsure."""
    options = {"endpointing": "manual"}
    if setting.how == "pause":
        options = {"endpointing": "vad", "silence_duration_ms": str(setting.pause_ms), "min_speech_duration_ms": "100"}

    async def begin(**more) -> Listener:
        line = client.speech_to_text_realtime_streaming.connect(
            language_code=language,
            model="saaras:v4",
            mode="codemix",
            stream_type="fast",
            timestamp_granularity="word",
            sample_rate=str(RATE),
            **options,
            **more,
        )
        ear = Listener(await open_lines.enter_async_context(line), setting)
        await ear.begin()
        return ear

    try:
        async with AsyncExitStack() as open_lines:
            try:
                ear = await begin(**({"keyterms": json.dumps(expect[:50], ensure_ascii=False)} if expect else {}))
            except (SarvamError, ApiError) as error:
                if not expect:
                    raise
                diary.write("expected words refused", error=str(error))
                ear = await begin()  # they only help, so do without them
            yield ear
    except ApiError as error:
        if error.status_code in (401, 403):
            raise SarvamError("Sarvam refused the API key. Check SARVAM_API_KEY in .env.") from error
        raise SarvamError(f"Could not reach Sarvam ({error.status_code}).") from error
    except OSError as error:
        raise SarvamError("Could not reach Sarvam. Check your internet connection.") from error
