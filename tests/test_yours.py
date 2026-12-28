"""You, telling the whole story in your own voice."""

import io
import wave
from base64 import b64encode
from types import SimpleNamespace as Thing

import pytest
from fastapi.testclient import TestClient
from sarvamai.core import ApiError

from server import main, story, yours
from server.tale import languages, tales


def words(seconds: float) -> bytes:
    out = io.BytesIO()
    with wave.open(out, "wb") as recording:
        recording.setparams((1, 2, 16000, 0, "NONE", ""))
        recording.writeframes(bytes(int(seconds * 16000) * 2))
    return out.getvalue()


@pytest.fixture
def sarvam(monkeypatch):
    asked = []

    async def convert(**question):
        asked.append(question)
        if "fail" in asked[0]:
            raise ApiError(status_code=429)
        return Thing(audio_b64=b64encode(b"your voice").decode())

    monkeypatch.setattr(yours, "sarvam", lambda: Thing(voice_cloning=Thing(convert=convert)))
    return asked


def ask(body=words(8), **query):
    return TestClient(main.app).post("/yours", params=query, content=body)


def test_you_tell_an_old_story_without_any_english(sarvam):
    reply = ask(language="ta-IN", tale="crow")
    assert (reply.status_code, reply.content, reply.headers["content-type"]) == (200, b"your voice", "audio/mpeg")
    [question] = sarvam
    crow = tales("ta-IN")["crow"]
    assert question["text"] == " ".join(crow.spoken(i, set()) for i in range(len(crow.lines))) and "{" not in question["text"]
    assert question["language_code"] == "ta-IN" and question["ref_audio"][1] == words(8)
    assert ask(language="or-IN", tale="crow").status_code == 200 and sarvam[1]["language_code"] == "od-IN"


def test_you_tell_the_story_that_was_made_for_you(sarvam):
    mine = {"title": "बादशाह", "english": "The King", "lines": ["एक {बादशाह|king} था।", "वह सो गया।"]}
    assert ask(language="hi-IN", same=story.seal("hi-IN", mine)).status_code == 200
    assert sarvam[0]["text"] == "एक बादशाह था। वह सो गया।"


def test_nobody_can_put_other_words_in_your_mouth(sarvam):
    assert [ask(**query).status_code for query in ({"tale": "nothing"}, {"same": "abc"}, {}, {"language": "xx-IN", "tale": "crow"})] == [404] * 4
    assert not sarvam


def test_only_a_short_recording_is_taken(sarvam):
    assert [ask(body, tale="crow").status_code for body in (b"", b"no sound", words(1), words(15.01), words(60))] == [400, 400, 400, 400, 413]
    assert not sarvam


def test_no_clip_is_no_trouble(sarvam):
    sarvam.append("fail")
    assert ask(tale="crow").status_code == 503


@pytest.mark.parametrize("language", languages())
def test_every_story_fits_into_one_request(language):
    assert all(len(yours.whole(language, tale, "")) <= 1000 for tale in tales(language))
