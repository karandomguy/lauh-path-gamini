"""Questions to Sarvam that run while the game goes on."""

from __future__ import annotations

import asyncio


class Helpers:
    def __init__(self):
        self.events: asyncio.Queue[dict] = asyncio.Queue()  # news for the browser
        self.helpers: set[asyncio.Task] = set()

    def tell(self, what: str, **about) -> None:
        self.events.put_nowait({"type": what, **about})

    def start(self, helper) -> None:
        """Run it in the background. The game goes on if it fails."""

        async def safely() -> None:
            try:
                await helper
            except Exception as error:  # the network and the SDK raise many kinds
                print(f"A helper failed, the game goes on: {error!r}")

        task = asyncio.create_task(safely())
        self.helpers.add(task)
        task.add_done_callback(self.helpers.discard)
