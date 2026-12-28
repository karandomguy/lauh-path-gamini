# लौह पथ गामिनी (Lauh Path Gamini)

**You speak your own language, right? So what was that word again?**

A voice game in 10 Indian languages. Dadi tells you her old stories, and every English word she slips in breaks the railway track. Say that word in your own language, out loud, before the train gets there.

### [▶ Play it now](https://karandomguy.github.io/lauh-path-gamini/) &nbsp;·&nbsp; [Watch it played by voice](https://karandomguy.github.io/lauh-path-gamini/ride.mp4) &nbsp;·&nbsp; [Watch Dadi make a new story](https://x.com/karandomguy/status/2136911789606719648)

![Dadi says “forest” and the track breaks. पेड़ is wrong, and the game says that it means “tree”. जंगल is right, and the train rolls on](docs/play.webp)

*Sarvam Year-End Hackathon 2026 · Track: Learn a New Skill · The resolution: “This year I will speak my own language without borrowing.”*

## Try it in 30 seconds

1. Open the [game](https://karandomguy.github.io/lauh-path-gamini/) in Chrome, press **Play with your voice** and allow the microphone. There is nothing to install and no account.
2. Dadi says “water” in the middle of a Hindi sentence. Say **पानी** (*paani*). The track is mended.
3. At the next word, say something wrong on purpose, such as **पेड़** (*ped*). The game tells you that it means “tree”.

Can't talk aloud right now? **Play without talking** has the same stories with taps.

## What a ride gives you

A ride takes about three minutes. Dadi tells you two old stories and a new one, and nobody knows when the aliens come:

| Aliens take the family | Dadi makes up a story for you | You hear yourself tell it | You challenge a friend |
| --- | --- | --- | --- |
| ![A ship in the evening sky holds three people in its beams, with the words hard work, hunter and teeth. Mummy floats back to the train, and the aliens ask: What is khaali?](docs/aliens.jpg) | ![The last stop, at sunset. A card says: made for you just now, The Stubborn Cloud. You missed friends and idea. New: never, song and rain](docs/new-story.jpg) | ![The ticket at the end, with a play button: You, telling The King's Sleep. Every word right. An AI copy of your voice, by Sarvam](docs/your-voice.jpg) | ![A friend's ticket shows both scores, and for each word who had it and who did not](docs/duel.jpg) |
| They only know English. Four words from this ride at once, in any order, and each one you say in your own language breaks a beam. | The words you just missed come back a minute later in a new story, with new words beside them. | The whole story in fluent Hindi, Tamil or Odia, with every word right, in your own voice. We keep no recording. | One link holds your stories, your words and your score to beat. There is no account and no database. |

[Everything about the ride, with pictures →](docs/the-ride.md)

## Why it matters

Many of us speak our mother tongue with an English word in every sentence. We say “idea” and “help” and “mistake” to our own grandmothers. We usually know the other word. It just does not come in time, and a word that is never used is a word that the next family will not hear.

A word list does not fix that, because the hard part is not knowing the word but finding it while you talk. So this game asks for it the way life does: in the middle of a story, out loud, with a train coming.

- **You find the word, you do not study it.** For new vocabulary, [recalling a word again and again helped people keep it, and studying it again did not](https://pubmed.ncbi.nlm.nih.gov/18276894/).
- **You say it.** [Words said aloud are remembered better than words read silently](https://journals.sagepub.com/doi/10.1177/0963721417691356).
- **What you miss comes back**, in this ride and the next, in another sentence. The ticket counts the ones you won back.
- **You use it under pressure.** The aliens ask for words that you met a minute ago, and there is no time to translate.

The builder's mother was the first to play it without help. She lost “winner” at the second stop. It came back in the story that Dadi made up for her, and this time she had it: विजेता. Since then, friends and family have played in Bengali, Tamil, Telugu and Kannada. [What the first player taught us →](docs/results.md#what-the-first-player-taught-us)

It is also for people who are only starting. Every word shows how it sounds in English letters, and Dadi's line is shown in English while she speaks. The first word waits until you get it, and you can pause at any time.

## What is new here

| | A word list or a quiz | Lauh Path Gamini |
| --- | --- | --- |
| **Who makes the mistake** | You | Dadi. She slips into English, and you put her right |
| **Where you meet the word** | On a card | In the middle of a sentence, as you would at home |
| **What counts** | The answer on the card | Any word that fits, and the purest scores double: पानी is good, जल is better |
| **If you are wrong** | “Try again” | You see what your word does mean, and why it did not fit |
| **When you finish** | It starts again | There is always a story you have not heard, made from the words you missed |
| **With friends** | Everyone gets other questions | One link, and they get your stories, your words and your score to beat |

## Sarvam is the game

![Bulbul v4 Flash tells the story and slips in an English word, which breaks the track. Saaras v4 hears your answer live. A word on our list counts at once. If it is not listed, Sarvam Prism decides whether it means the same. If not, Sarvam 105B says what the word does mean, or rescues a right word that was misheard](docs/how.png)

| Product | Model | Job in the game | Without it | Code |
| --- | --- | --- | --- | --- |
| **Bulbul** | `bulbul:v4-flash` | Dadi, who says “एक घने forest में एक शेर सो रहा था” in one breath, and the station announcer. 1,470 lines in 10 languages, and every new story | Nobody tells the story | [voice.py](server/voice.py) |
| **Saaras**, realtime | `saaras:v4` | Hears your answer while you are still saying it, even four words in one breath, and knows which words to expect | Nobody hears you | [saaras.py](server/saaras.py) |
| **Sarvam Prism** | `sarvam-prism` | Decides whether a word that is not on our list means the same as the English one | Good answers would be called wrong | [meaning.py](server/meaning.py) |
| | | Picks the best of four new stories, drops a word that means something else in its line, and finds English words in Indian letters | Dadi would tell stories that make no sense, and teach you “plan” | [story.py](server/story.py) |
| **Sarvam 105B** | `sarvam-105b` | Says what a wrong word means, and rescues a right word that was misheard | You would only hear “try again” | [meaning.py](server/meaning.py) |
| **Token Factory** | `gemma4` | Writes the last story of every ride, in ten languages, from words you missed and words you have not met | Every ride would be the same | [story.py](server/story.py) |
| **Voice Cloning**, from Content Studio | `voices/clone` | You, telling the whole story at the end, from about ten seconds of single words | You would never hear yourself say more than one word | [yours.py](server/yours.py) |
| **Sarvam Translate** | `sarvam-translate:v1` | Puts each new story in English at the bottom of the screen | Beginners could not follow it | [story.py](server/story.py) |


A train does not wait, so they have to be quick. Prism judges a word in 0.15 seconds, 105B explains a wrong one in 0.14, and a whole new story is written, checked, translated and spoken in 3.3. You can see them at work while you play, and your ticket lists what each of them did in your ride. [All the measurements →](docs/results.md)

## Run it

You need Python 3.10 or newer, Chrome and a [Sarvam API key](https://dashboard.sarvam.ai).

```bash
git clone https://github.com/karandomguy/lauh-path-gamini
cd lauh-path-gamini
bash run.sh
```

It sets itself up, asks for your key once, and opens the game at `http://localhost:8000`. The key stays in `.env`, which Git ignores. The [tests](docs/run-and-host.md#tests) need no key.

## Read more

| | |
| --- | --- |
| [The ride](docs/the-ride.md) | The stops, the rules, the aliens, the new stories, your own voice, playing against a friend |
| [How it works](docs/how-it-works.md) | Judging an answer, making a story, a ride inside a link, breaking the track at the right moment |
| [What we measured](docs/results.md) | Speed, accuracy, the first player, and what it cannot do yet |
| [Run it, host it, add to it](docs/run-and-host.md) | Tests, putting it online, adding words, stories and languages |

## Thanks

Made for the Sarvam Year-End Hackathon 2026, in the track Learn a New Skill.

The fonts are Baloo 2 and its sisters for the other scripts by Ek Type, and Yatra One by Catherine Leigh Schmidt, all under the Open Font License. Yatra One is modelled on the hand-painted signs of Mumbai's local trains, which is why it is here. Apart from the two voices, everything you see and hear is drawn and played by the code in `web/game`.
