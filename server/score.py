"""Score a test take: which English words were caught, which own words were
wrongly called English, and how long each verdict took."""

from __future__ import annotations

from dataclasses import dataclass
from difflib import SequenceMatcher
from statistics import median

from .english import Spotter, plain

# What the game needs before it is worth drawing a single plank.
CAUGHT, FALSE_PER_MINUTE, SECONDS, IN_TIME = 0.85, 1.0, 2.5, 0.8


@dataclass(frozen=True)
class Said:
    text: str
    english: bool


def read_truth(sentences: list[str]) -> list[Said]:
    """Sentences mark English words with stars: "मैं *office* गया"."""
    return [Said(w.replace("*", ""), "*" in w) for s in sentences for w in s.split() if plain(w)]


def align(said: list[Said], heard: list[dict], spot: Spotter) -> list[tuple[Said | None, dict | None]]:
    """Line up what was said with what was heard, allowing for words lost or added."""

    def key(text: str) -> str:
        english = spot(text)
        return english.word if english else plain(text)

    def unlike(a: str, b: str) -> float:
        return 0.0 if a == b else 1.3 * (1 - SequenceMatcher(None, a, b).ratio())

    a, b = [key(s.text) for s in said], [key(h["text"]) for h in heard]
    gap = 0.7
    cost = [[0.0] * (len(b) + 1) for _ in range(len(a) + 1)]
    for i in range(len(a) + 1):
        for j in range(len(b) + 1):
            if i or j:
                cost[i][j] = min(
                    cost[i - 1][j] + gap if i else 1e9,
                    cost[i][j - 1] + gap if j else 1e9,
                    cost[i - 1][j - 1] + unlike(a[i - 1], b[j - 1]) if i and j else 1e9,
                )
    pairs, i, j = [], len(a), len(b)
    while i or j:
        if i and j and cost[i][j] == cost[i - 1][j - 1] + unlike(a[i - 1], b[j - 1]):
            i, j = i - 1, j - 1
            pairs.append((said[i], heard[j]))
        elif i and cost[i][j] == cost[i - 1][j] + gap:
            i -= 1
            pairs.append((said[i], None))
        else:
            j -= 1
            pairs.append((None, heard[j]))
    return pairs[::-1]


def score(said: list[Said], heard: list[dict], seconds: float, spot: Spotter) -> dict:
    pairs = align(said, heard, spot)
    english = [(s, h) for s, h in pairs if s and s.english]
    caught = [h for s, h in english if h and h["by"]]
    # Judge speed by final text. Partial text is quicker but only knows the words on our list.
    first = [h["delay"] for h in caught if h["delay"] is not None]
    final = [h["final_delay"] for h in caught if h["final_delay"] is not None]
    wrong = [{"heard": h["text"], "said": s.text if s else ""} for s, h in pairs if h and h["by"] and not (s and s.english)]
    minutes = max(seconds / 60, 0.01)
    result = {
        "english": len(english),
        "caught": len(caught),
        "by_codemix": sum(h["by"] == "codemix" for h in caught),
        "missed": [{"said": s.text, "heard": h["text"] if h else ""} for s, h in english if not (h and h["by"])],
        "wrong": wrong,
        "wrong_per_minute": round(len(wrong) / minutes, 1),
        "first_sign": round(median(first), 2) if first else None,
        "typical_delay": round(median(final), 2) if final else None,
        "in_time": round(sum(d <= SECONDS for d in final) / len(final), 2) if final else 0,
        "seconds": round(seconds),
    }
    result["checks"] = {
        "caught": bool(english) and len(caught) / len(english) >= CAUGHT,
        "wrong": result["wrong_per_minute"] < FALSE_PER_MINUTE,
        "speed": result["in_time"] >= IN_TIME,
    }
    result["go"] = all(result["checks"].values())
    return result
