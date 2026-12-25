"""One place that knows the API key."""

from __future__ import annotations

import os

from sarvamai import AsyncSarvamAI
from sarvamai.environment import SarvamAIEnvironment


class SarvamError(Exception):
    """Something the player or developer should read."""


def sarvam() -> AsyncSarvamAI:
    key = os.environ.get("SARVAM_API_KEY", "")
    if not key:
        raise SarvamError("No API key. Put SARVAM_API_KEY in the .env file and restart.")
    options = {}
    if base := os.environ.get("SARVAM_URL"):  # tests point this at a stand-in
        options["environment"] = SarvamAIEnvironment(base=base, creative=base, production=base.replace("http", "ws", 1))
    return AsyncSarvamAI(api_subscription_key=key, **options)
