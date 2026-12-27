import json
import re
import shutil

from server import site
from server.site import build
from server.tale import languages, tales


def test_the_button_version_needs_no_server(tmp_path):
    build(tmp_path / "site")
    page = (tmp_path / "site" / "index.html").read_text("utf-8")
    assert '<body class="taps">' in page
    [code] = {path.parent for path in (tmp_path / "site").glob("*/api")}
    assert len(languages()) == 10 and languages()[0] == "hi-IN"
    for language, water in {"hi-IN": "पानी", "ta-IN": "தண்ணீர்", "bn-IN": "জল"}.items():
        pack = json.loads((code / "api" / f"{language}.json").read_text("utf-8"))
        assert [t["id"] for t in pack["tales"]] == list(tales(language)) and pack["tales"][0]["accepts"]["water"][0] == water
        assert [known["code"] for known in pack["languages"]] == languages()
    assert not list((tmp_path / "site").glob("test.*")), "the speech test needs a server"


def test_the_page_knows_where_the_voice_server_is(tmp_path):
    build(tmp_path / "site", "https://voice.example.app/")
    assert '<body data-voice="https://voice.example.app">' in (tmp_path / "site" / "index.html").read_text("utf-8")


def test_every_change_gets_a_new_address(tmp_path, monkeypatch):
    """Or a browser that was here a minute ago would run the old code in the new page."""
    web = shutil.copytree(site.WEB, tmp_path / "web", ignore=shutil.ignore_patterns("voice", "fonts", "*.mp4"))
    monkeypatch.setattr(site, "WEB", web)

    def address(name: str) -> str:
        build(tmp_path / name)
        page = (tmp_path / name / "index.html").read_text("utf-8")
        used = re.findall(r'(?:src|href)="(\w+)/game/[\w.]+"', page)
        assert len(used) == 2 and len(set(used)) == 1, "the style and the code belong together"
        for file in ["game/main.js", "game/game.css", "game/hammer.svg", "mic.js", "mic-worklet.js", "talk.js", "api/hi-IN.json"]:
            assert (tmp_path / name / used[0] / file).is_file(), file
        assert not (tmp_path / name / "game").exists()
        return used[0]

    before = address("one")
    assert address("two") == before, "nothing changed, so browsers may keep what they have"
    (web / "game" / "main.js").write_text("// new", "utf-8")
    assert address("three") != before
