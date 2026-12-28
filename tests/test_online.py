"""The public voice server: who may talk, and how much."""

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from server import game, online, story
from server.saaras import BYTES_PER_SECOND

FROM_US = {"origin": "https://karandomguy.github.io"}


@pytest.fixture
def visitor(monkeypatch):
    """Someone at our door, with a judge who says ready and counts the pieces of sound."""

    async def converse(browser, *_, **__):
        await browser.accept()
        await browser.send_json({"type": "ready"})
        pieces = 0
        while (message := await browser.receive()).get("text") != "stop" and message["type"] != "websocket.disconnect":
            pieces += "bytes" in message
        if message["type"] != "websocket.disconnect":
            await browser.send_json({"type": "done", "pieces": pieces})

    monkeypatch.setattr(game, "converse", converse)
    monkeypatch.setattr(online, "shares", online.Shares(minutes=1, each=0.5, lines=3, lines_each=2, stories=3, stories_each=2))
    return TestClient(online.app)


def call(visitor, address="1.1.1.1", **headers):
    return visitor.websocket_connect("/ws/tale?id=crow", headers={**FROM_US, "x-forwarded-for": address, **headers})


def play(visitor, seconds, address="1.1.1.1"):
    with call(visitor, address) as line:
        if (first := line.receive_json())["type"] == "ready":
            line.send_bytes(bytes(int(seconds * BYTES_PER_SECOND)))
            line.send_text("stop")
            assert line.receive_json() == {"type": "done", "pieces": 1}
        return first


def test_only_our_page_may_talk(visitor):
    for origin in ("https://example.com", "https://karandomguy.github.io.example.com", ""):
        with pytest.raises(WebSocketDisconnect), call(visitor, origin=origin):
            pass
    assert play(visitor, 1)["type"] == "ready"


def test_our_page_can_ask_if_voice_is_open(visitor):
    reply = visitor.get("/hello", headers=FROM_US)
    assert reply.json() == {"open": True, "aliens": True} and reply.headers["access-control-allow-origin"] == FROM_US["origin"]
    assert "access-control-allow-origin" not in visitor.get("/hello", headers={"origin": "https://example.com"}).headers


def test_there_is_nothing_else_here(visitor):
    for path in ("/docs", "/openapi.json", "/api/hi-IN.json", "/voice/hi-IN/pure.mp3", "/ws/tale"):
        assert visitor.get(path).status_code == 404
    assert visitor.get("/", follow_redirects=False).headers["location"].endswith("/lauh-path-gamini/")


def test_each_address_gets_its_share(visitor):
    assert play(visitor, 31)["type"] == "ready"
    refused = play(visitor, 1)
    assert refused["type"] == "error" and "all your voice time" in refused["message"]
    assert "all your" in play(visitor, 1, "9.9.9.9, 1.1.1.1")["message"], "a made-up address in front does not help"
    assert play(visitor, 1, "2.2.2.2")["type"] == "ready"


def test_a_day_ends_and_another_begins(visitor, monkeypatch):
    play(visitor, 31), play(visitor, 31, "2.2.2.2")
    assert visitor.get("/hello").json() == {"open": False, "aliens": True}
    assert "Today's voice time" in play(visitor, 1, "3.3.3.3")["message"]
    now = online.time.time()
    monkeypatch.setattr(online.time, "time", lambda: now + online.DAY)
    assert visitor.get("/hello").json() == {"open": True, "aliens": True} and play(visitor, 1)["type"] == "ready"


def test_each_address_gets_a_few_new_stories_a_day(visitor, monkeypatch):
    async def tell(language, missed, new):
        return {"title": missed[0]}

    monkeypatch.setattr(story, "tell", tell)

    def ask(address="1.1.1.1", origin=FROM_US["origin"]):
        return visitor.post("/story?missed=king,song", headers={"origin": origin, "x-forwarded-for": address})

    assert ask(origin="https://example.com").status_code == 403
    first = ask()
    assert first.json() == {"title": "king"} and first.headers["access-control-allow-origin"] == FROM_US["origin"]
    assert [ask().status_code, ask().status_code, ask("2.2.2.2").status_code, ask("3.3.3.3").status_code] == [200, 429, 200, 429]
    now = online.time.time()
    monkeypatch.setattr(online.time, "time", lambda: now + online.DAY)
    assert ask().status_code == 200 and visitor.get("/story?missed=king,song").status_code == 405


def test_only_so_many_talk_at_once(visitor):
    with call(visitor) as one, call(visitor) as two:
        assert one.receive_json() == two.receive_json() == {"type": "ready"}
        assert "Many people" in play(visitor, 1)["message"]
        with call(visitor, "2.2.2.2") as three:
            assert three.receive_json() == {"type": "ready"}
            assert "Many people" in play(visitor, 1, "3.3.3.3")["message"]
    assert play(visitor, 1)["type"] == "ready"


def test_a_story_in_your_own_voice_has_the_same_door_and_its_own_share(visitor):
    def ask(origin=FROM_US["origin"], address="1.1.1.1"):
        return visitor.post("/yours?tale=crow", content=b"no sound", headers={"origin": origin, "x-forwarded-for": address}).status_code

    assert ask("https://example.com") == 403
    assert online.shares.story("1.1.1.1") and online.shares.story("1.1.1.1") and not online.shares.story("1.1.1.1"), "no new stories left today"
    assert [ask(), ask(), ask()] == [400, 400, 429], "but this counts apart"
