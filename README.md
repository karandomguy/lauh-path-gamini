# लौह पथ गामिनी (Lauh Path Gamini)

**You always say it in English. Learn it in your own language.** [Play it now](https://karandomguy.github.io/lauh-path-gamini/), or [watch it played by voice](https://x.com/karandomguy/status/2136424332037623935).

Dadi has just learned English. She tells you her old stories, and every English word she slips in breaks the railway track. Say that word in your own language, out loud, before the train gets there. If you are late, someone from the family leaves by parachute.

![Dadi has said “king” and “challenge”, and both words have broken the track](docs/crack.jpg)

## Why it matters

Many of us speak our mother tongue with an English word in every sentence. We say “idea” and “help” and “mistake” to our own grandmothers. We usually know the other word. It just does not come in time, and a word that is never used is a word that the next family will not hear.

A word list does not fix that, because the hard part is not knowing the word but finding it while you talk. So this game asks for it the way life does: in the middle of a story, out loud, with a train coming.

It is also for people who are only starting:

- Every word shows how it sounds in English letters, so you can play without reading the script: पानी, *paani*.
- Dadi's line is shown in English while she speaks, so you follow the story and not only the word.
- The words you miss come back first in the next game, and your ticket counts the ones you know.
- The very first word waits for you, and you can pause at any time.

You can play in 10 languages: हिंदी, বাংলা, मराठी, ગુજરાતી, ਪੰਜਾਬੀ, ଓଡ଼ିଆ, தமிழ், తెలుగు, ಕನ್ನಡ and മലയാളം. Hindi has all six levels. The other nine have the first three, each with its own grandmother, from Thakuma to Muthashi.

Made for the Sarvam Year-End Hackathon 2026, in the track Learn a New Skill.

## Play

| The whole game on one board, and you can try it there | Too late | Home |
| --- | --- | --- |
| ![The title shows the game in three pictures, and the second one can be played](docs/title.jpg) | ![Sharma ji floats down under a parachute](docs/lost.jpg) | ![Fireworks, and a ticket with the words you met, here in Tamil](docs/home.jpg) |

Any fitting word mends the track. Pure Hindi scores double, so पानी is good and जल is better. After an everyday word you see the pure one for next time.

| Level | Dadi tells | English words | Time for each | What is new |
| --- | --- | --- | --- | --- |
| 1 | The Thirsty Crow | 3 | 10 seconds | The first word waits until you get it |
| 2 | The Lion and the Mouse | 4 | 8 seconds | Double points for pure Hindi |
| 3 | The Tortoise and the Hare | 5 | 7 seconds | Two words can come at once |
| 4 | Birbal's Khichdi | 6 | 6 seconds | A faster train |
| 5 | Dadi's Own Story | 7 | 5 seconds | No letters to help you |
| 6 | You tell the story | your own | 45 seconds | Your own English breaks the track, and silence costs a passenger too |

If nobody falls off in a level, someone who did comes back. Dadi picks other words each time, and words you have not met come first.

Can't talk aloud right now? **Play without talking** plays the stories with taps. That is the version [online](https://karandomguy.github.io/lauh-path-gamini/) today. The voice version needs a server, and runs on your own computer with the steps below. If the connection breaks in the middle of a story, the game goes on with taps too.

## Run it

You need Python 3.10 or newer, Chrome and a [Sarvam API key](https://dashboard.sarvam.ai).

```bash
bash run.sh
```

It sets itself up, asks for your key once, and opens the game. The key stays in `.env`, which Git ignores.

Dadi and the announcer have 889 lines in the ten languages, all recorded with Bulbul v4 Flash and kept in `web/voice`. If you change a story, the new lines are spoken the first time they are needed. This records all the missing ones at once, in `recordings/voice`:

```bash
.venv/bin/python -m server.voice
```

While you play on your own computer, `recordings/diary.jsonl` notes what was said, what Sarvam answered and how long it took. It is text only, and Git ignores it too. A public server keeps no notes.

## What Sarvam does here

| Product | Job in the game | Code |
| --- | --- | --- |
| **Bulbul v4 Flash** | Dadi, who says “एक घने forest में एक शेर सो रहा था” in one breath, and the station announcer | `server/voice.py` |
| **Saaras v4**, realtime, codemix | Hears your answer while you are still saying it, and knows which words to expect. In the last level it writes your English in Latin letters, so the game knows what to break | `server/saaras.py` |
| **Sarvam Prism** | Decides whether a Hindi word that is not on our list means the same as the English one | `server/meaning.py` |
| **Sarvam 105B** | In the last level, finds a Hindi word for any English you let slip, and knows that a name like Zomato needs none | `server/words.py` |

### Is the answer right?

The Hindi list has about 250 answers for 44 words, and each other language has about 100 for 22. They are compared by sound, so बग़ीचा, बगीचे and बगिचा all count. The Indian scripts share one plan in Unicode, so the same rules know that காட்டில் is காடு (`server/match.py`). That needs no network, so a listed word counts while you are still saying it. If you find a word we did not think of, Prism decides. If you are wrong, you hear about it and try again (`server/quiz.py`).

The microphone only sends sound while a word is waiting, or while the story is yours.

### How does a word sound?

The same shared plan lets one small table spell all ten languages in English letters, and each script only adds its habits: the silent “a” of the north, the “o” of Bengali, and Tamil's க, which is *k* or *g* depending on its neighbours (`web/game/sounds.js`).

### When does Dadi say each word?

The track should break exactly when she says “forest”, but Bulbul sends sound without word timings. So the game looks for the pauses in her voice, matches them to the commas in the line, and shares out the talking between two pauses by the length of the words (`web/game/timing.js`).

### Did you say something in English?

In the last level, two signals mark a word as English, because each covers the other's weak spot.

| Signal | Covers | When |
| --- | --- | --- |
| Latin letters in codemix text | Any English word | A moment later, in final text |
| A list of everyday English words in Indian script, such as “ऑफिस” | Common words | While you are still speaking, in partial text |

Final text only arrives when a piece of speech ends, and a player who is trying not to stop talking gives no long pauses. So the server ends each piece itself, at the first small dip in the voice (`Cutter` in `server/saaras.py`).

People who speak two languages slip every few seconds. If each slip were dangerous, nobody would reach the end. So only one crack is dangerous at a time, and the others are just counted (`server/referee.py`).

## Put it online

The page needs no server and no key when you play it with taps. This builds it into a folder that any web host can serve:

```bash
python3 -m server.site site
```

`.github/workflows/page.yml` does the same on every push and publishes the result with GitHub Pages.

To play that page by voice, something has to hold the key and listen. `server/online.py` does only that, on Google Cloud Run in Mumbai. In Google's Cloud Shell:

```bash
git clone --depth 1 https://github.com/karandomguy/lauh-path-gamini
bash lauh-path-gamini/deploy.sh
```

It asks for your Sarvam key, keeps it in Secret Manager, and prints the address for `VOICE_SERVER` in the workflow. If you publish the page somewhere else, put its address in `PAGE` first.

- It sleeps while nobody plays. The page wakes it as soon as it opens.
- It only answers to our page. It counts the sound it hears, and stops at 120 minutes a day for everyone together and 30 for one address. After that, the page is played with taps.
- It keeps no recordings and no notes.

## Better stories, better words

The stories are in `data/tales`, one file for each language, and everything else on the screen is in `data/text`. Those two files are all that a new language needs. What each line means in English is in `data/meaning.json`, once for all languages. A line of a story looks like this:

```text
एक घने {जंगल|forest} में एक शेर सो रहा था।
```

Under each story is a list of other answers that count. A star marks the purest words, which score double. The words for the last level are in `data/own/hi-IN.json`. The nine newer languages have not been checked by someone who grew up with them, so if your grandmother has a better word, please send a pull request.

## Tests

```bash
.venv/bin/pip install pytest
.venv/bin/python -m pytest
node --test tests/track.test.mjs
```

They need no key. `tests/fake_sarvam.py` stands in for Sarvam and speaks the same messages.

There is also a track test at `/test.html`. We built it before the game, to check that Sarvam catches English fast enough to run a train on. It scores three things: English words caught (at least 85%), wrong alarms (fewer than one a minute), and speed (80% of verdicts within 2.5 seconds). Its recordings stay in `recordings/`, which Git ignores.

## Thanks

The fonts are Baloo 2 and its sisters for the other scripts by Ek Type, and Yatra One by Catherine Leigh Schmidt, all under the Open Font License. Yatra One is modelled on the hand-painted signs of Mumbai's local trains, which is why it is here. Apart from the two voices, everything you see and hear is drawn and played by the code in `web/game`.
