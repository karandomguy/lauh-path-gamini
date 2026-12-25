import json

import pytest

from server import diary


def test_a_public_server_keeps_no_notes(tmp_path, monkeypatch):
    monkeypatch.setattr(diary, "FILE", tmp_path / "diary.jsonl")
    monkeypatch.delenv("KEEP_DIARY", raising=False)
    diary.write("heard", text="नमस्ते")
    assert not diary.FILE.exists()


def test_answers_and_failures_are_both_noted(tmp_path, monkeypatch):
    monkeypatch.setattr(diary, "FILE", tmp_path / "recordings" / "diary.jsonl")
    monkeypatch.setenv("KEEP_DIARY", "yes")
    with diary.timed("prism", english="office") as facts:
        facts["sure"] = {"दफ़्तर": 0.97}
    with pytest.raises(ValueError), diary.timed("bulbul", line="crow-1"):
        raise ValueError("no sound")
    good, bad = map(json.loads, diary.FILE.read_text("utf-8").splitlines())
    assert good["sure"] == {"दफ़्तर": 0.97} and good["took"] >= 0
    assert "no sound" in bad["error"]
