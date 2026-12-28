"""Compare words by how they sound, not letter by letter.

People say दफ़्तरों for दफ़्तर, and speech recognition writes बगीचे, बग़ीचा or बगिचा
for what sounds the same to anyone. A game should be as generous as a listener.

The Indian scripts share one plan in Unicode: ক, ક, க and క all sit where क does,
in their own block. So we move every word over to Devanagari and need only one
set of rules.
"""

from __future__ import annotations

import re
from difflib import SequenceMatcher

from .english import plain

# What Hindi adds to a word: दफ़्तरों, चीज़ें, पहचानना, सँभालकर
ENDINGS = {plain("क" + e)[1:] for e in "ों ें ो ी े ा ियाँ ियों ना ने नी ता ते ती कर ूँ ूँगा ूँगी ेंगे ेंगी ेगा ेगी िए िये या ये यी ई ए एँ ओं ात ाला ाने ाचा ाची ाचे ावर ांनी ांना ला त".split()}
# Letters that many people say alike
ALIKE = str.maketrans({"व": "ब", "ष": "स", "श": "स", "ण": "न", "ं": "न", "ी": "ि", "ू": "ु", "ै": "े", "ौ": "ो", "ई": "इ", "ऊ": "उ", "ऐ": "ए", "औ": "ओ", "ळ": "ल", "्": None, "ः": None})
VOWELS = "ािीुूेैोौं"
# Letters that do not follow the shared plan: Malayalam and Bengali final letters, Tamil's extra ones,
# short e and o in the south, and Punjabi's sign for a double letter
ODD = str.maketrans("ൺൻർൽൾൿৎୱனறழ", "णनरलळकतबनरळ") | str.maketrans("ੰॆॊऎऒ", "ंेोएओ") | dict.fromkeys(map(ord, "ੱౕౖೕೖൗ়਼઼଼"))
SHARED = {code: chr(0x900 + code % 0x80) for code in range(0x980, 0xD80)}


def devanagari(word: str) -> str:
    return word.translate(ODD).translate(SHARED).translate(ODD)


def plain_words(phrase: str) -> list[str]:
    return [p for w in re.split(r"[\s-]+", phrase) if (p := plain(w))]


def sound(word: str) -> str:
    return re.sub("म्(?=[पफबभम])", "ं", devanagari(word)).replace("ृ", "रि").replace("क्ष", "छ").translate(ALIKE)


def alike(said: str, wanted: str) -> bool:
    """Both words are already plain."""
    if said == wanted or (len(wanted) >= 3 and said.startswith(wanted) and said[len(wanted) :] in ENDINGS):
        return True
    a, b = sound(said), sound(wanted)
    if a == b:
        return True
    if wanted[0] > "\u097f":  # Tamil, Bengali and the others add much to the end of a word: காடு, காட்டில்
        stem = sound(devanagari(wanted).rstrip(VOWELS + "्"))
        if len(stem) >= 3 and a.startswith(stem) and len(a) - len(stem) <= 6:
            return True
    if min(len(said), len(wanted)) >= 4 and sound(said.rstrip(VOWELS)) == sound(wanted.rstrip(VOWELS)):  # बगीचा, बगीचों
        return True
    return min(len(a), len(b)) >= 5 and slips(a, b) <= (2 if min(len(a), len(b)) >= 9 else 1)


def slips(a: str, b: str) -> int:
    """How many letters must change to turn one word into the other."""
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        before, row[0] = row[0], i
        for j, y in enumerate(b, 1):
            before, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, before + (x != y))
    return row[-1]


def contains(said: list[str], own: list[str]) -> bool:
    """True if this word or phrase was said."""
    if not own:
        return False
    if any(all(alike(s, o) for s, o in zip(said[i:], own)) for i in range(len(said) - len(own) + 1)):
        return True
    # Recognition may join or split a long word: लौहपथ गामिनी, महा विद्यालय
    whole = sound("".join(own))
    runs = (sound("".join(said[i : i + size])) for size in range(1, len(own) + 2) for i in range(len(said) - size + 1))
    return any(run == whole or (len(whole) >= 8 and slips(run, whole) <= 1) for run in runs)


# The bones of a word: its consonants, without the difference between k and g or t and d, which Tamil does not write
BONES = {bone: letters for bone, letters in zip("KCTPSNMRLVH", ("कखगघ", "चछजझ", "टठडढतथदध", "पफबभ", "शषस", "ङञणनं", "म", "र", "लळ", "व", "ह"))}
INDIAN = str.maketrans({letter: bone for bone, letters in BONES.items() for letter in letters})
LATIN = [("sh", "S"), ("ch", "C"), ("dg", "C"), ("th", "T"), ("ph", "P"), ("ck", "K"), ("gh", ""), (r"c(?=[eiy])", "S"), (r"g(?=[ei])", "C"), ("[jz]", "C"), ("x", "KS"), ("[ckgq]", "K"), ("[td]", "T"), ("[pbf]", "P"), ("s", "S"), ("n", "N"), ("m", "M"), ("r", "R"), ("l", "L"), ("[vw]", "V"), ("h", "H")]


def bones(own: str, english: str) -> tuple[str, str]:
    a, b = devanagari(plain(own)).translate(INDIAN), english.lower()
    for letters, bone in LATIN:
        b = re.sub(letters, bone, b)
    return tuple(re.sub(r"(.)\1+", r"\1", re.sub("[^A-Z]", "", word)) for word in (a, b))


def borrowed(own: str, english: str) -> bool:
    """True if this is only the English word in Indian letters, such as गार्डन. Our own words can come close: দাঁত is teeth."""
    a, b = bones(own, english)
    return bool(a and b) and SequenceMatcher(None, a, b).ratio() >= 0.75


def surely_borrowed(own: str, english: str) -> bool:
    """The same, but only if nothing at all is different."""
    a, b = bones(own, english)
    return a == b and len(a) >= 4


def nearest(said: str, listed: list[str]) -> str | None:
    """The word on our list that sounds most like this one, if any comes close."""
    close = {own: SequenceMatcher(None, sound(plain(said)), sound(plain(own))).ratio() for own in listed}
    best = max(close, key=close.get)
    return best if close[best] >= 0.6 else None
