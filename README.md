# लौह पथ गामिनी (Lauh Path Gamini)

**You always say it in English. Learn it in your own language.**

*Sarvam Year-End Hackathon 2026 · Track: Learn a New Skill · The resolution: “This year I will speak my own language without borrowing.”*

A voice game in 10 Indian languages. Dadi tells you her old stories, and every English word she slips in breaks the railway track. Say that word in your own language, out loud, before the train gets there.

### [▶ Play it now](https://karandomguy.github.io/lauh-path-gamini/) &nbsp;·&nbsp; [Watch it played by voice](https://karandomguy.github.io/lauh-path-gamini/ride.mp4) &nbsp;·&nbsp; [Watch Dadi make a new story](https://x.com/karandomguy/status/2136911789606719648)

![Dadi says “forest” and the track breaks. पेड़ is wrong, and the game says that it means “tree”. जंगल is right, and the train rolls on](docs/play.webp)

## Try it in 30 seconds

1. Open the [game](https://karandomguy.github.io/lauh-path-gamini/) in Chrome, press **Play with your voice** and allow the microphone. There is nothing to install and no account.
2. Dadi says “water” in the middle of a Hindi sentence. Say **पानी** (*paani*). The track is mended.
3. At the next word, say something wrong on purpose, such as **पेड़** (*ped*). The game tells you that it means “tree”.

Can't talk aloud right now? **Play without talking** has the same stories with taps.

## It grows with you

| Dadi makes a new story for you | From words you missed and new ones | And you see what you won back |
| --- | --- | --- |
| ![A card for the story Two Sisters and the Umbrella. You missed umbrella and stranger. New: garden and rain](docs/new-story.jpg) | ![Dadi says stranger in the new story, and the track breaks](docs/new-word.jpg) | ![The ticket says: you got both words you missed before, and 2 new ones. You know 14 of 84 words in Hindi](docs/progress.jpg) |

A list you have finished has nothing more to teach. This game keeps going, in Hindi so far:

- **What you miss comes back.** While you read your ticket, Dadi makes up a story around the words you missed. It is a new sentence each time, so you learn the word and not the line.
- **New words join in.** Every story also reaches for words you have not met, from 84 in all. That is 40 more than the five old stories have.
- **It gets harder as you get better.** A new story starts with 8 seconds for each word and two letters to help you. When you know 45 words, it is 6 seconds and one letter.
- **It waits for you.** The story stays in your browser until you play it. When you come back tomorrow, it is on the first page, next to the number of words you know.

## Why it matters

Many of us speak our mother tongue with an English word in every sentence. We say “idea” and “help” and “mistake” to our own grandmothers. We usually know the other word. It just does not come in time, and a word that is never used is a word that the next family will not hear.

A word list does not fix that, because the hard part is not knowing the word but finding it while you talk. So this game asks for it the way life does: in the middle of a story, out loud, with a train coming.

Research on memory points the same way. For new vocabulary, [recalling a word again and again helped people keep it, and studying it again did not](https://pubmed.ncbi.nlm.nih.gov/18276894/). And [words said aloud are remembered better than words read silently](https://journals.sagepub.com/doi/10.1177/0963721417691356). So there is no list to study first. You find the word, you say it, and if you missed it, it comes back later in another sentence.

It is also for people who are only starting. Every word shows how it sounds in English letters, and Dadi's line is shown in English while she speaks. The first word waits until you get it, and you can pause at any time.

## What is new here

| | A word list or a quiz | Lauh Path Gamini |
| --- | --- | --- |
| **Who makes the mistake** | You | Dadi. She slips into English, and you put her right |
| **Where you meet the word** | On a card | In the middle of a sentence, as you would at home |
| **What counts** | The answer on the card | Any word that fits, and the purest scores double: पानी is good, जल is better |
| **If you are wrong** | “Try again” | You see what your word does mean, and why it did not fit |
| **When you finish** | It starts again | Dadi makes a new story from the words you missed and words you have not met (in Hindi so far) |

## Sarvam is the game

![Bulbul v4 Flash tells the story and slips in an English word, which breaks the track. Saaras v4 hears your answer live. A word on our list counts at once. If it is not listed, Sarvam Prism decides whether it means the same. If not, Sarvam 105B says what the word does mean, or rescues a right word that was misheard](docs/how.png)

| Product | Job in the game | Without it | Code |
| --- | --- | --- | --- |
| **Bulbul v4 Flash** | Dadi, who says “एक घने forest में एक शेर सो रहा था” in one breath, and the station announcer. 928 lines in 10 languages, and every new story | Nobody tells the story | `server/voice.py` |
| **Saaras v4**, realtime | Hears your answer while you are still saying it, and knows which words to expect | Nobody hears you | `server/saaras.py` |
| **Sarvam Prism**, on Token Factory | Decides whether a word that is not on our list means the same as the English one | Good answers would be called wrong | `server/meaning.py` |
| | Picks the best of four new stories, and drops a word that means something else in its line | Dadi would tell stories that make no sense | `server/story.py` |
| **Sarvam 105B**, on Token Factory | Says what a wrong word means, and rescues a right word that was misheard | You would only hear “try again” | `server/meaning.py` |
| **Gemma 4**, on Token Factory | Writes the new stories, from words you missed and words you have not met | After five stories there would be nothing more to learn | `server/story.py` |
| **Sarvam Translate** | Puts each new story in English at the bottom of the screen | Beginners could not follow it | `server/story.py` |

A train does not wait, so they have to be quick. We measured them on 25 and 26 December:

| | Asked | Usual time | Result |
| --- | --- | --- | --- |
| **Prism**, during real games | 62 times | 0.15 seconds | A listed word needs no question at all, and counts while you are still saying it |
| **105B**, on a test of wrong answers | 57 times | 0.14 seconds | 43 of 43 real words in 10 languages explained correctly |
| **Gemma 4 and Prism**, writing and choosing a new story | 20 times | 1.5 seconds | 20 of 20 gave a story, and 19 of them had new words |
| **A whole new story**, translated and spoken too | 6 times | 2.4 to 4.8 seconds | It is there before you have read your ticket |

## The levels

| The whole game on one board, and you can try it there | Too late | Home |
| --- | --- | --- |
| ![The title shows the game in three pictures, and the second one can be played](docs/title.jpg) | ![Sharma ji floats down under a parachute](docs/lost.jpg) | ![Fireworks, and a ticket with the words you met, here in Tamil](docs/home.jpg) |

| Level | Dadi tells | English words | Time for each | What is new |
| --- | --- | --- | --- | --- |
| 1 | The Thirsty Crow | 3 | 10 seconds | The first word waits until you get it |
| 2 | The Lion and the Mouse | 4 | 8 seconds | Double points for pure Hindi |
| 3 | The Tortoise and the Hare | 5 | 7 seconds | Two words can come at once |
| 4 | Birbal's Khichdi | 6 | 6 seconds | A faster train |
| 5 | Dadi's Own Story | 7 | 5 seconds | No letters to help you |

If you are late, someone from the family leaves by parachute. If nobody falls off in a level, someone who did comes back. Dadi picks other words each time.

You can play in हिंदी, বাংলা, मराठी, ગુજરાતી, ਪੰਜਾਬੀ, ଓଡ଼ିଆ, தமிழ், తెలుగు, ಕನ್ನಡ and മലയാളം. Hindi has all five stories. The other nine have three so far, each with its own grandmother, from Thakuma to Muthashi.

## Run it

You need Python 3.10 or newer, Chrome and a [Sarvam API key](https://dashboard.sarvam.ai).

```bash
bash run.sh
```

It sets itself up, asks for your key once, and opens the game. The key stays in `.env`, which Git ignores.

Dadi and the announcer have 928 lines in the ten languages, all recorded with Bulbul v4 Flash and kept in `web/voice`. If you change a story, the new lines are spoken the first time they are needed. This records all the missing ones at once, in `recordings/voice`:

```bash
.venv/bin/python -m server.voice
```

While you play on your own computer, `recordings/diary.jsonl` notes what was said, what Sarvam answered and how long it took. It is text only, and Git ignores it too. A public server keeps no notes.

## How it works

### Is the answer right?

The Hindi list has about 400 answers for 84 words, and each other language has about 100 for 22. They are compared by sound, so बग़ीचा, बगीचे and बगिचा all count. The Indian scripts share one plan in Unicode, so the same rules know that காட்டில் is காடு (`server/match.py`).

If your word is not on the list, Prism is asked. If Prism says no, 105B says what the word means. When Saaras writes छंव for छाँव, 105B can still tell that you meant “shade”, and it counts. The game never waits more than 1.5 seconds for that. If you repeat Dadi's English word, or say गार्डन, you are told that it is English (`server/quiz.py`).

The microphone only sends sound while a word is waiting. If the connection breaks in the middle of a story, the game goes on with taps.

### Where does a new story come from?

The browser remembers the words you missed. At the end of a ride it sends the last five, and the words you have not met. Then, in `server/story.py`:

1. We choose two of the missed words that must be in the story, from two different old stories if we can. The other missed words and the new ones may join if they fit.
2. Gemma 4 writes four stories at once. We tried Sarvam 105B and DeepSeek too. 105B was the quickest, but its stories were harder to follow.
3. Our code marks where the story first says each word. That is where Dadi will say it in English.
4. Prism says how likely it is that a story makes sense, is good Hindi and ends with a smile. A story with new words is worth more. The best one wins, and if none is good, there is one more try.
5. Prism also checks that each word means the same in its line as the English one. If it does not, Dadi simply says it in Hindi.
6. Sarvam Translate writes the English lines, and Bulbul speaks the story as Dadi.

Your answers are judged by our own lists and Prism, as in the other stories. The story and your missed words stay in your browser. The server gets the words, makes the story and forgets both.

### How does a word sound?

The same shared plan lets one small table spell all ten languages in English letters, and each script only adds its habits: the silent “a” of the north, the “o” of Bengali, and Tamil's க, which is *k* or *g* depending on its neighbours (`web/game/sounds.js`).

### When does Dadi say each word?

The track should break exactly when she says “forest”, but Bulbul sends sound without word timings. So the game looks for the pauses in her voice, matches them to the commas in the line, and shares out the talking between two pauses by the length of the words (`web/game/timing.js`).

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
- It only answers to our page. It counts the sound it hears, and stops at 120 minutes a day for everyone together and 30 for one address. After that, the page is played with taps. It also tells no more than 60 new stories a day, and 12 for one address.
- It keeps no recordings and no notes.

## Better stories, better words

The stories are in `data/tales`, one file for each language, and everything else on the screen is in `data/text`. Those two files are all that a new language needs. What each line means in English is in `data/meaning.json`, once for all languages. A line of a story looks like this:

```text
एक घने {जंगल|forest} में एक शेर सो रहा था।
```

Under each story is a list of other answers that count. The words that only new stories use are in `data/more`, and a language gets new stories once it has that file and a station named `story` in `data/text`. A star marks the purest words, which score double. The nine newer languages have not been checked by someone who grew up with them, so if your grandmother has a better word, please send a pull request.

## What it cannot do yet

- New stories are only in Hindi. The other nine languages have three of the five old stories.
- Someone who grew up with each of those nine languages still has to check the words.
- We have not measured how many words a player still knows a week later. The research above is about learning words in general, not about this game.
- Rare words can be misheard. In our last test with new words, 10 of 11 spoken answers were heard right. आखेटक (hunter) was not.

## Tests

```bash
.venv/bin/pip install pytest
.venv/bin/python -m pytest
node --test tests/track.test.mjs
```

They need no key. `tests/fake_sarvam.py` stands in for Sarvam and speaks the same messages.

## Thanks

Made for the Sarvam Year-End Hackathon 2026, in the track Learn a New Skill.

The fonts are Baloo 2 and its sisters for the other scripts by Ek Type, and Yatra One by Catherine Leigh Schmidt, all under the Open Font License. Yatra One is modelled on the hand-painted signs of Mumbai's local trains, which is why it is here. Apart from the two voices, everything you see and hear is drawn and played by the code in `web/game`.
