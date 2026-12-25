import json

from server.site import build
from server.tale import tales


def test_the_button_version_needs_no_server(tmp_path):
    build(tmp_path / "site")
    page = (tmp_path / "site" / "index.html").read_text("utf-8")
    assert '<body class="taps">' in page
    shown = json.loads((tmp_path / "site" / "api" / "tales.json").read_text("utf-8"))
    assert [t["id"] for t in shown] == list(tales("hi-IN")) and shown[0]["accepts"]["water"][0] == "पानी"
    assert not list((tmp_path / "site").glob("test.*")), "the speech test needs a server"
