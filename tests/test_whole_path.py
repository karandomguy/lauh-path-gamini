"""Speak to the real server, with a stand-in for Sarvam at the other end."""

import asyncio
import json
import os
import socket
import subprocess
import sys
import time
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import pytest
from websockets.asyncio.client import connect

from server.saaras import SETTINGS, listen
from server.sarvam import sarvam

from .test_words import tone

ROOT = Path(__file__).parent.parent
SCRIPT = [
    {"native": "मैं", "codemix": "मैं", "start": 0.5, "end": 0.8},
    {"native": "ऑफिस", "codemix": "office", "start": 0.8, "end": 1.4},
    {"native": "गया", "codemix": "गया", "start": 1.4, "end": 1.9},
    {"native": "नीस", "codemix": "niece", "start": 2.2, "end": 2.8},
    {"native": "मिली", "codemix": "मिली", "start": 2.8, "end": 3.3},
    {"native": "दफ़्तर", "codemix": "दफ़्तर", "start": 3.7, "end": 4.3},
    {"native": "में", "codemix": "में", "start": 4.3, "end": 4.8},
]
SOUND = tone(0.5, 0) + tone(1.4) + tone(0.3, 0) + tone(1.1) + tone(0.4, 0) + tone(1.1) + tone(0.5, 0)


def two_free_ports() -> tuple[int, int]:
    with socket.socket() as a, socket.socket() as b:  # both open at once, so they cannot be the same
        a.bind(("127.0.0.1", 0)), b.bind(("127.0.0.1", 0))
        return a.getsockname()[1], b.getsockname()[1]


@pytest.fixture
def server(tmp_path, request):
    """Our server on one port and the stand-in on another."""
    script = tmp_path / "script.json"
    script.write_text(json.dumps(SCRIPT), "utf-8")
    fake, ours = two_free_ports()
    env = {**os.environ, "FAKE_SCRIPT": str(script), "SARVAM_URL": f"http://127.0.0.1:{fake}", "SARVAM_API_KEY": getattr(request, "param", "good-key"), "RECORDINGS": str(tmp_path / "kept"), "KEEP_DIARY": "yes"}
    run = lambda app, port: subprocess.Popen([sys.executable, "-m", "uvicorn", app, "--port", str(port), "--log-level", "warning"], cwd=ROOT, env=env)
    both = [run("tests.fake_sarvam:app", fake), run("server.main:app", ours)]
    for port in (fake, ours):
        for _ in range(100):
            try:
                socket.create_connection(("127.0.0.1", port), 0.2).close()
                break
            except OSError:
                time.sleep(0.1)
    os.environ["FAKE_AT"] = f"http://127.0.0.1:{fake}"
    yield f"ws://127.0.0.1:{ours}/ws/talk"
    for process in both:
        process.kill()


async def speak(url: str) -> list[dict]:
    async with connect(url) as line:
        messages = [json.loads(await line.recv())]
        if messages[0]["type"] == "ready":
            for i in range(0, len(SOUND), 3200):
                await line.send(SOUND[i : i + 3200])
                await asyncio.sleep(0.1)
            await line.send("stop")
        async for message in line:
            messages.append(json.loads(message))
        return messages


@pytest.mark.parametrize("setting", ["quick", "steady", "flush", "pause-250"])
def test_english_is_caught_early_and_confirmed_by_codemix(server, setting):
    messages = asyncio.run(speak(f"{server}?language=hi-IN&setting={setting}"))
    done = messages[-1]
    assert done["type"] == "done"
    assert [w["text"] for w in done["words"]] == [w["codemix"] for w in SCRIPT]
    office, niece = done["words"][1], done["words"][3]
    assert (office["english"], office["by"], niece["english"], niece["by"]) == ("office", "codemix", "niece", "codemix")
    assert office["delay"] < office["final_delay"], "the word list should spot a common word before codemix does"
    assert niece["delay"] == niece["final_delay"] < 2.5
    partial = [w["english"] for m in messages if m["type"] == "partial" for w in m["words"]]
    assert "office" in partial and "niece" not in partial


def test_a_take_is_scored_compared_and_kept(server, tmp_path):
    done = asyncio.run(speak(server))[-1]
    said = {"take": done["take"], "words": [{"text": w["codemix"], "english": w["native"] in ("ऑफिस", "नीस")} for w in SCRIPT]}

    def post(path: str) -> dict | list:
        url = server.replace("ws:", "http:").replace("/ws/talk", path)
        with urlopen(Request(url, json.dumps(said).encode(), {"Content-Type": "application/json"})) as reply:
            return json.load(reply)

    assert post("/api/score")["caught"] == 2
    assert {s["setting"]: s["caught"] for s in post("/api/compare")}["steady"] == 2
    kept = json.loads((tmp_path / "kept" / f"{done['take']}.json").read_text("utf-8"))
    assert {"said", "result", "settings"} <= kept.keys()


def test_dadi_asks_and_the_player_answers(server):
    """Listed words, a word only Prism knows, and a wrong one."""

    async def play() -> tuple[list[dict], list[str]]:
        async with connect(server.replace("/ws/talk", "/ws/tale?id=crow")) as line:
            news = [json.loads(await line.recv())]
            for id, (english, answer) in enumerate([("water", "जल"), ("garden", "रसोई"), ("idea", "सूझबूझ")]):
                await line.send(json.dumps({"type": "ask", "id": id, "english": english}))
                expected = say(answer)
                for _ in range(2):
                    for piece in (tone(0.7), tone(0.6, 0)):
                        for i in range(0, len(piece), 3200):
                            await line.send(piece[i : i + 3200])
                            await asyncio.sleep(0.02)
                await asyncio.sleep(0.8)
                await line.send(json.dumps({"type": "lost", "id": id}))
            await line.send("stop")
            async for message in line:
                news.append(json.loads(message))
            return news, expected

    def say(text: str) -> list[str]:
        with urlopen(Request(os.environ["FAKE_AT"] + "/say", json.dumps({"text": text}).encode(), {"Content-Type": "application/json"})) as reply:
            return json.load(reply)

    news, expected = asyncio.run(play())
    verdicts = [(m["type"], m["own"], m.get("means")) for m in news if m["type"] in ("right", "wrong")]
    assert verdicts == [("right", "जल", None), ("wrong", "रसोई", "kitchen"), ("right", "सूझबूझ", None)]
    assert "उपाय" in expected and "बाग़" in expected, "Saaras should know which words to expect"


def test_a_new_story_is_written_spoken_and_played(server):
    http = server.replace("ws:", "http:").replace("/ws/talk", "")
    with urlopen(Request(f"{http}/story?missed=king,letter&new=river", method="POST")) as reply:
        story = json.load(reply)
    assert set(story["accepts"]) == {"king", "letter"} and story["voices"].keys() == {"title-new", "new-1", "new-2-king", "new-3-letter", "new-4", "new-5"}
    assert "{letter}" in story["meaning"][2]

    async def play() -> list[dict]:
        async with connect(server.replace("/ws/talk", "/ws/tale?id=new&words=king,letter")) as line:
            news = [json.loads(await line.recv())]
            await line.send(json.dumps({"type": "story", "lines": story["says"]}))
            await line.send(json.dumps({"type": "ask", "id": 0, "english": "letter"}))
            with urlopen(Request(os.environ["FAKE_AT"] + "/say", json.dumps({"text": "पत्र"}).encode(), {"Content-Type": "application/json"})) as reply:
                news.append(json.load(reply))
            for piece in (tone(0.7), tone(0.6, 0)) * 2:
                for i in range(0, len(piece), 3200):
                    await line.send(piece[i : i + 3200])
                    await asyncio.sleep(0.02)
            await line.send("stop")
            return news + [json.loads(message) async for message in line]

    news = asyncio.run(play())
    assert "चिट्ठी" in news[1] and "पत्र" in [m.get("own") for m in news[2:] if m["type"] == "right"]


def test_the_player_can_answer_in_another_language(server):
    async def play() -> list[dict]:
        async with connect(server.replace("/ws/talk", "/ws/tale?id=lion&language=or-IN")) as line:
            news = [json.loads(await line.recv())]
            await line.send(json.dumps({"type": "ask", "id": 0, "english": "forest"}))
            with urlopen(Request(os.environ["FAKE_AT"] + "/say", json.dumps({"text": "ବଣ"}).encode(), {"Content-Type": "application/json"})):
                pass
            for piece in (tone(0.7), tone(0.6, 0)) * 2:
                for i in range(0, len(piece), 3200):
                    await line.send(piece[i : i + 3200])
                    await asyncio.sleep(0.02)
            await line.send("stop")
            return news + [json.loads(message) async for message in line]

    assert ("right", "ବଣ") in [(m["type"], m.get("own")) for m in asyncio.run(play())]


def test_the_game_goes_on_if_the_expected_words_are_refused(server, monkeypatch):
    monkeypatch.setenv("SARVAM_URL", os.environ["FAKE_AT"])
    monkeypatch.setenv("SARVAM_API_KEY", "good-key")

    async def begin() -> str:
        async with listen(sarvam(), "hi-IN", SETTINGS["answer"], ["refuse"]) as ear:
            return ear.setting.how

    assert asyncio.run(begin()) == "turns"


def test_dadi_only_says_her_own_lines(server):
    def ask(name: str) -> str:
        with urlopen(server.replace("ws:", "http:").replace("/ws/talk", f"/voice/hi-IN/{name}.mp3")) as reply:
            return reply.headers["Content-Type"]

    assert ask("crow-1-water") == ask("gone-sharma") == "audio/mpeg"
    for bad in ("crow-1-forest", "read-this-out", "..%2F..%2F.env"):
        with pytest.raises(HTTPError, match="404"):
            ask(bad)


@pytest.mark.parametrize("server", ["bad-key"], indirect=True)
def test_a_bad_key_is_explained(server):
    messages = asyncio.run(speak(server))
    assert messages[-1]["type"] == "error" and "Sarvam" in messages[-1]["message"]
