"""Compare words by how they sound, not letter by letter.

People say दफ़्तरों for दफ़्तर, and speech recognition writes बगीचे, बग़ीचा or बगिचा
for what sounds the same to anyone. A game should be as generous as a listener.

The Indian scripts share one plan in Unicode: ক, ક, க and క all sit where क does,
in their own block. So we move every word over to Devanagari and need only one
set of rules.
"""

from __future__ import annotations

import re

from .english import plain

# Glue words. Asking Prism about them would be a waste.
GLUE = {plain(w) for w in "है हैं हूँ था थी थे हो का की के को से में पर और या कि तो ही भी ने मैं हम वो वह ये यह उस इस एक जो सो नहीं हाँ जी मेरा मेरी मेरे मुझे हमें आप तुम क्या अब गया गई गए रहा रही रहे करना कर किया".split()}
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
