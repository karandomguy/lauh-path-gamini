import asyncio

from server.line import carry
from server.saaras import BYTES_PER_SECOND

SECOND = {"type": "websocket.receive", "bytes": bytes(BYTES_PER_SECOND)}


class Browser:
    def __init__(self, *messages):
        self.messages = list(messages)

    async def receive(self):
        return self.messages.pop(0)


class Ear:
    """Counts the seconds it hears."""

    seconds = 0
    finished = False

    async def hear(self, pcm):
        self.seconds += len(pcm) / BYTES_PER_SECOND

    async def finish(self):
        self.finished = True

    async def results(self):
        while not self.finished:
            await asyncio.sleep(0)
        return
        yield


def listen_to(*messages, longest=5) -> int:
    ear = Ear()
    asyncio.run(carry(Browser(*messages), ear, longest, on_text=None))
    assert ear.finished
    return ear.seconds


def test_a_forgotten_tab_is_cut_off():
    assert listen_to(*[SECOND] * 20) == 5


def test_a_slow_start_does_not_shorten_the_ride():
    assert listen_to(*[SECOND] * 4, {"type": "websocket.receive", "text": "go"}, *[SECOND] * 20) == 9


def test_stop_ends_it():
    assert listen_to(SECOND, {"type": "websocket.receive", "text": "stop"}, SECOND) == 1
