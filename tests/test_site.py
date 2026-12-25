import json

from server.site import build
from server.tale import languages, tales


def test_the_button_version_needs_no_server(tmp_path):
    build(tmp_path / "site")
    page = (tmp_path / "site" / "index.html").read_text("utf-8")
    assert '<body class="taps">' in page
    assert len(languages()) == 10 and languages()[0] == "hi-IN"
    for language, water in {"hi-IN": "पानी", "ta-IN": "தண்ணீர்", "bn-IN": "জল"}.items():
        pack = json.loads((tmp_path / "site" / "api" / f"{language}.json").read_text("utf-8"))
        assert [t["id"] for t in pack["tales"]] == list(tales(language)) and pack["tales"][0]["accepts"]["water"][0] == water
        assert [known["code"] for known in pack["languages"]] == languages()
    assert not list((tmp_path / "site").glob("test.*")), "the speech test needs a server"


def test_the_page_knows_where_the_voice_server_is(tmp_path):
    build(tmp_path / "site", "https://voice.example.app/")
    assert '<body data-voice="https://voice.example.app">' in (tmp_path / "site" / "index.html").read_text("utf-8")
