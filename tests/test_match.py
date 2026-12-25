import pytest

from server.match import contains, plain_words


@pytest.mark.parametrize(
    "said, own",
    [
        ("दफ्तरों में", "दफ़्तर"),  # another spelling and an ending
        ("बगीचा", "बग़ीचे"),
        ("बिजेता", "विजेता"),  # व and ब
        ("उत्सुक्ता", "उत्सुकता"),
        ("कंकड पत्थर", "कंकड़-पत्थर"),
        ("मुझे लगता है", "मुझे लगता है"),
        ("महा विद्यालय", "महाविद्यालय"),  # split in two
        ("लोहपथ गामिनी", "लौह पथ गामिनी"),  # joined
        ("लोह पत गामिनी", "लौह पथ गामिनी"),
    ],
)
def test_words_that_sound_right_count(said, own):
    assert contains(plain_words(said), plain_words(own))


@pytest.mark.parametrize(
    "said, own",
    [("कामयाब", "काम"), ("दान", "दाँत"), ("मंगल", "जंगल"), ("राम", "आराम"), ("गामिनी", "लौह पथ गामिनी"), ("मुझे वह लगता है", "मुझे लगता है"), ("", "पानी")],
)
def test_other_words_do_not(said, own):
    assert not contains(plain_words(said), plain_words(own))
