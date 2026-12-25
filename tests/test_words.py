from array import array
from math import pi, sin

from server.english import Spotter, plain
from server.saaras import RATE, SETTINGS, Cutter
from server.score import read_truth, score

spot = Spotter("hi-IN")


def test_codemix_marks_english_in_latin_letters():
    assert spot("phone").by == "codemix"
    assert spot("Weekend,").word == "weekend"
    assert spot("मेरा") is None
    assert spot("9840950950") is None


def test_list_knows_common_words_however_they_are_spelled():
    assert spot("ऑफिस").word == spot("ऑफ़िस").word == "office"
    assert spot("मीटिंग्स").word == "meeting"
    assert plain("पहुँचा।") == plain("पहुंचा")


def test_own_words_that_sound_english_stay_safe():
    for word in "बस पर दफ़्तर काफ़ी सर वक़्त ज़रूरत का है".split():
        assert spot(word) is None, word


def heard(text: str, delay: float = 1.0) -> list[dict]:
    return [{"text": w, "by": (v := spot(w)) and v.by, "delay": 0.3 if v else None, "final_delay": delay if v else None} for w in text.split()]


def test_a_clean_take_is_a_go():
    said = read_truth(["आज *traffic* बहुत था।", "मैं *office* *late* पहुँचा।"])
    result = score(said, heard("आज traffic बहुत था मैं office late पहुंचा"), 60, spot)
    assert result["go"] and result["caught"] == result["english"] == 3 and not result["wrong"]


def test_misses_and_wrong_alarms_are_named():
    said = read_truth(["मेरी *niece* का *phone* आया और वह हँसी।"])
    result = score(said, heard("मेरी नीस का phone आया or वह हँसी", 3.0), 60, spot)
    assert result["missed"] == [{"said": "niece", "heard": "नीस"}]
    assert result["wrong"] == [{"heard": "or", "said": "और"}]
    assert not result["go"] and not result["checks"]["speed"]


def tone(seconds: float, loud: int = 8000) -> bytes:
    return array("h", (int(loud * sin(2 * pi * 180 * i / RATE)) for i in range(int(seconds * RATE)))).tobytes()


def cuts(sound: bytes, name: str) -> list[float]:
    cutter, size = Cutter(SETTINGS[name]), RATE // 10 * 2
    return [round((i + size) / 2 / RATE, 1) for i in range(0, len(sound), size) if cutter.feed(sound[i : i + size])]


def test_cuts_at_the_first_dip_after_enough_speech():
    assert cuts(tone(0.6) + tone(0.2, 0) + tone(1.0) + tone(0.2, 0) + tone(0.5), "steady") == [2.0]


def test_cuts_anyway_when_the_speaker_never_pauses():
    assert cuts(tone(6.0), "steady") == [2.8, 5.6]


def test_silence_is_never_cut():
    assert cuts(tone(10.0, 0), "steady") == []
