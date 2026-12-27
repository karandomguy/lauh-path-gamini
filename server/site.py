"""Builds the page that any web host can serve: Dadi's stories, played with taps.

Run `python -m server.site folder`. GitHub runs it for our public page. If VOICE_SERVER
is the address of a server.online, you can also play that page by voice.
"""

from __future__ import annotations

import hashlib
import json
import os
import shutil
import sys
from pathlib import Path

from .tale import languages, pack

WEB = Path(__file__).parent.parent / "web"
CODE = ["game", "mic.js", "mic-worklet.js", "talk.js"]


def build(folder: Path, voice_server: str = "") -> None:
    shutil.copytree(WEB, folder, ignore=shutil.ignore_patterns("test.*", "style.css", *CODE), dirs_exist_ok=True)
    packs = {f"{language}.json": json.dumps(pack(language), ensure_ascii=False) for language in languages()}
    # Browsers keep files for some minutes. Someone who comes back right after a change would get the new page with
    # old code, and that does not run. So the code and the texts live in a folder with a new name for every change.
    files = [path for name in CODE for path in sorted([WEB / name, *(WEB / name).rglob("*")]) if path.is_file()]
    version = hashlib.sha256(b"".join([path.read_bytes() for path in files] + [text.encode() for text in packs.values()])).hexdigest()[:10]
    for path in files:
        copy = folder / version / path.relative_to(WEB)
        copy.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy(path, copy)
    (folder / version / "api").mkdir(exist_ok=True)
    for name, text in packs.items():
        (folder / version / "api" / name).write_text(text, "utf-8")
    page = folder / "index.html"
    body = f'<body data-voice="{voice_server.rstrip("/")}">' if voice_server else '<body class="taps">'
    page.write_text(page.read_text("utf-8").replace("<body>", body).replace('"game/', f'"{version}/game/'), "utf-8")


if __name__ == "__main__":
    build(Path(sys.argv[1]), os.environ.get("VOICE_SERVER", ""))
