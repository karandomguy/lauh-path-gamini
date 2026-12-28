# Run it, host it, add to it

[← Back to the README](../README.md)

## On your computer

You need Python 3.10 or newer, Chrome and a [Sarvam API key](https://dashboard.sarvam.ai).

```bash
bash run.sh
```

It sets itself up, asks for your key once, and opens the game. The key stays in `.env`, which Git ignores.

Dadi and the announcer have 1,480 lines in the ten languages, all recorded with Bulbul v4 Flash and kept in `web/voice`. If you change a story, the new lines are spoken the first time they are needed. This records all the missing ones at once, in `recordings/voice`:

```bash
.venv/bin/python -m server.voice
```

While you play on your own computer, `recordings/diary.jsonl` notes what was said, what Sarvam answered and how long it took. It is text only, and Git ignores it too. A public server keeps no notes.

## Tests

```bash
.venv/bin/pip install pytest
.venv/bin/python -m pytest
node --test tests/track.test.mjs
```

They need no key. `tests/fake_sarvam.py` stands in for Sarvam and speaks the same messages. GitHub runs them after every push (`.github/workflows/tests.yml`).

## Put it online

The page needs no server and no key when you play it with taps. This builds it into a folder that any web host can serve:

```bash
python3 -m server.site site
```

`.github/workflows/page.yml` does the same on every push and publishes the result with GitHub Pages.

To play that page by voice, something has to hold the key, listen and make the new stories. `server/online.py` does only that, on Google Cloud Run in Mumbai. In Google's Cloud Shell:

```bash
git clone --depth 1 https://github.com/karandomguy/lauh-path-gamini
bash lauh-path-gamini/deploy.sh
```

It asks for your Sarvam key, keeps it in Secret Manager, and prints the address for `VOICE_SERVER` in the workflow. If you publish the page somewhere else, put its address in `PAGE` first.

- It sleeps while nobody plays. The page wakes it as soon as it opens.
- It only answers to our page. It counts the sound it hears, and stops at 120 minutes a day for everyone together and 30 for one address. After that, the page is played with taps. It also tells no more than 60 new stories a day, and 12 for one address, and as many again in the player's own voice.
- It keeps no recordings and no notes.

## Better stories, better words

The stories are in `data/tales`, one file for each language, and everything else on the screen is in `data/text`. Those two files are all that a new language needs. What each line means in English is in `data/meaning.json`, once for all languages. A line of a story looks like this:

```text
एक घने {जंगल|forest} में एक शेर सो रहा था।
```

Under each story is a list of other answers that count. The words that only new stories use are in `data/more`. A star marks the purest words, which score double. For the nine newer languages, Prism was asked about every new answer, and Sarvam Translate gave a word from our list for nine in ten. They have not been checked line by line by someone who grew up with them, so if your grandmother has a better word, please send a pull request.
