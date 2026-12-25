"""Builds the version of the game that needs no server: Dadi's stories, played with taps.

Run `python -m server.site folder`. GitHub runs it for our public page.
"""

from __future__ import annotations

import json
import shutil
import sys
from pathlib import Path

from .tale import tales

WEB = Path(__file__).parent.parent / "web"


def build(folder: Path, language: str = "hi-IN") -> None:
    shutil.copytree(WEB, folder, ignore=shutil.ignore_patterns("test.*", "style.css"), dirs_exist_ok=True)
    (folder / "api").mkdir(exist_ok=True)
    (folder / "api" / "tales.json").write_text(json.dumps([tale.shown() for tale in tales(language).values()], ensure_ascii=False), "utf-8")
    page = folder / "index.html"
    page.write_text(page.read_text("utf-8").replace("<body>", '<body class="taps">'), "utf-8")


if __name__ == "__main__":
    build(Path(sys.argv[1]))
