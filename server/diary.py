"""Short text notes about each ride, to see how well Sarvam's answers fit the game.

run.sh switches them on for your own computer. A public server writes nothing.
"""

from __future__ import annotations

import json
import os
import time
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path

RECORDINGS = Path(os.environ.get("RECORDINGS") or Path(__file__).parent.parent / "recordings")  # tests use their own folder
FILE = RECORDINGS / "diary.jsonl"


def write(what: str, **facts) -> None:
    if os.environ.get("KEEP_DIARY") != "yes":
        return
    FILE.parent.mkdir(exist_ok=True)
    line = {"at": datetime.now().isoformat(timespec="milliseconds"), "what": what, **facts}
    with FILE.open("a", encoding="utf-8") as file:
        file.write(json.dumps(line, ensure_ascii=False) + "\n")


@contextmanager
def timed(what: str, **facts) -> Iterator[dict]:
    """Note how long a question to Sarvam took. Put the answer in the dict this gives you."""
    began = time.monotonic()
    try:
        yield facts
    except Exception as error:
        facts["error"] = " ".join(str(part) for part in (repr(error), getattr(error, "status_code", ""), getattr(error, "body", "")) if part)
        raise
    finally:
        write(what, took=round(time.monotonic() - began, 3), **facts)
