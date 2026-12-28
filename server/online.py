"""The voice half of our public page. It listens, judges, makes new stories and tells one in your voice, and does nothing else.

GitHub serves the page, its pictures and Dadi's voice. This small server only holds
the key, so it can sleep while nobody plays. Strangers will find it, and their talking
costs us credits. So it answers to our own page only, and everyone gets a fair share.
Google may put the server to sleep, and then it starts counting again.
"""

from __future__ import annotations

import json
import os
import time
from collections import Counter, defaultdict

from fastapi import FastAPI, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse

from . import game, story, yours
from .saaras import BYTES_PER_SECOND

PAGE = os.environ.get("PAGE", "https://karandomguy.github.io/lauh-path-gamini/")
HOME = "/".join(PAGE.split("/")[:3])  # what a browser sends as the origin of our page
DAY = 24 * 60 * 60


class Shares:
    """How much we have listened and how many stories we have told today, to everyone and to each address."""

    def __init__(self, minutes: float, each: float, lines: int, lines_each: int, stories: int = 0, stories_each: int = 0):
        self.minutes, self.each, self.lines, self.lines_each = minutes, each, lines, lines_each
        self.stories, self.stories_each = stories, stories_each
        self.day, self.heard, self.told, self.open = 0, Counter(), defaultdict(Counter), Counter()

    def today(self) -> Counter:
        if (day := int(time.time() // DAY)) != self.day:
            self.day = day
            self.heard.clear()
            self.told.clear()
        return self.heard

    def spent(self) -> bool:
        return self.today().total() >= self.minutes * 60

    def refusal(self, who: str) -> str | None:
        """Why this address cannot play by voice now, or nothing if it can."""
        if self.spent():
            return "Today's voice time is used up. You can still play by tapping."
        if self.today()[who] >= self.each * 60:
            return "You have used all your voice time for today. You can still play by tapping."
        if self.open.total() >= self.lines or self.open[who] >= self.lines_each:
            return "Many people are talking to Dadi right now. Try again in a minute, or play by tapping."
        return None

    def story(self, who: str, kind: str = "/story") -> bool:
        """Takes one of today's stories, if there is one left for this address. The ones in your own voice count apart."""
        self.today()
        told = self.told[kind]
        if told.total() >= self.stories or told[who] >= self.stories_each:
            return False
        told[who] += 1
        return True


shares = Shares(
    minutes=float(os.environ.get("VOICE_MINUTES", 120)),
    each=float(os.environ.get("VOICE_MINUTES_EACH", 30)),  # a whole office can share one address
    lines=int(os.environ.get("VOICE_LINES", 12)),
    lines_each=int(os.environ.get("VOICE_LINES_EACH", 4)),
    stories=int(os.environ.get("STORIES", 60)),
    stories_each=int(os.environ.get("STORIES_EACH", 12)),
)


class Door:
    """Stands before every voice line and every new story: checks where they come from, and counts them."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send) -> None:
        story = scope["type"] == "http" and scope["method"] == "POST" and scope["path"] in ("/story", "/yours")
        if scope["type"] != "websocket" and not story:
            return await self.app(scope, receive, send)
        headers = {name.decode(): value.decode("latin-1") for name, value in scope["headers"]}
        # Google adds the real address at the end. Anything before it could be made up.
        who = headers.get("x-forwarded-for", "").split(",")[-1].strip() or (scope.get("client") or ["?"])[0]
        ours = headers.get("origin") == HOME
        if story:
            app = self.app if ours and shares.story(who, scope["path"]) else Response(status_code=429 if ours else 403)
            return await app(scope, receive, send)
        if not ours:
            await receive()
            return await send({"type": "websocket.close", "code": 4403})
        if why := shares.refusal(who):
            await receive()
            await send({"type": "websocket.accept"})
            await send({"type": "websocket.send", "text": json.dumps({"type": "error", "message": why})})
            return await send({"type": "websocket.close", "code": 1000})

        async def counted() -> dict:
            message = await receive()
            shares.today()[who] += len(message.get("bytes") or b"") / BYTES_PER_SECOND
            return message

        shares.open[who] += 1
        try:
            await self.app(scope, counted, send)
        finally:
            shares.open[who] -= 1


app = FastAPI(title="Lauh Path Gamini, by voice", docs_url=None, redoc_url=None, openapi_url=None)
app.include_router(game.router)
app.include_router(story.router)
app.include_router(yours.router)
app.add_middleware(Door)
app.add_middleware(CORSMiddleware, allow_origins=[HOME])


@app.get("/hello")
def hello() -> dict:
    """Our page asks this first. It wakes the server up, and tells the page if voice is open today.
    `aliens` says that this server can hear four words at once, because the page may be newer than the server."""
    return {"open": not shares.spent(), "aliens": True}


@app.get("/")
def home() -> RedirectResponse:
    return RedirectResponse(PAGE)
