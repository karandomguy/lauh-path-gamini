"""Builds the page that any web host can serve: Dadi's stories, played with taps.

Run `python -m server.site folder`. GitHub runs it for our public page. If VOICE_SERVER
is the address of a server.online, you can also play that page by voice.
"""

from __future__ import annotations

import json
import os
import shutil
import sys
from pathlib import Path

from .tale import languages, pack

WEB = Path(__file__).parent.parent / "web"


def build(folder: Path, voice_server: str = "") -> None:
    shutil.copytree(WEB, folder, ignore=shutil.ignore_patterns("test.*", "style.css"), dirs_exist_ok=True)
    (folder / "api").mkdir(exist_ok=True)
    for language in languages():
        (folder / "api" / f"{language}.json").write_text(json.dumps(pack(language), ensure_ascii=False), "utf-8")
    page = folder / "index.html"
    body = f'<body data-voice="{voice_server.rstrip("/")}">' if voice_server else '<body class="taps">'
    page.write_text(page.read_text("utf-8").replace("<body>", body), "utf-8")


if __name__ == "__main__":
    build(Path(sys.argv[1]), os.environ.get("VOICE_SERVER", ""))
