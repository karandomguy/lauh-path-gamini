# How it works

[← Back to the README](../README.md)

![Bulbul v4 Flash tells the story and slips in an English word, which breaks the track. Saaras v4 hears your answer live. A word on our list counts at once. If it is not listed, Sarvam Prism decides whether it means the same. If not, Sarvam 105B says what the word does mean, or rescues a right word that was misheard](how.png)

## Is the answer right?

Hindi has about 390 answers for 84 words, and each other language has about 300 for 82. They are compared by sound, so बग़ीचा, बगीचे and बगिचा all count. The Indian scripts share one plan in Unicode, so the same rules know that காட்டில் is காடு (`server/match.py`).

If your word is not on the list, Prism is asked. If Prism says no, 105B says what the word means. When Saaras writes छंव for छाँव, 105B can still tell that you meant “shade”, and it counts. The game never waits more than 1.5 seconds for that. If you repeat Dadi's English word, or say गार्डन, you are told that it is English (`server/quiz.py`).

When the aliens come, four words are open at once, and people say them in one breath. So nothing that Saaras writes is used up by a right answer: every new bit of text is checked against all the words still in the air. The ones you already got are taken out before anything is called wrong.

The microphone only sends sound while a word is waiting. If the connection breaks in the middle of a story, the game goes on with taps.

Prism is generous, and once it let हार्डवर्क pass as “hard work”. So a word with exactly the consonants of the English one is never sent to Prism. It is English in Indian letters, and the game says so (`server/match.py`).

## How does the game know how hard to be?

It keeps one number, the heat, and your answers move it (`Nerve` in `web/game/levels.js`). An answer with more than half of the time left makes it hotter, a slow one leaves it alone, and a miss cools it down a lot. Every step takes 12 percent off the time for the next word, but nobody gets less than 3 seconds. So somebody who needs 6 seconds for a word ends up with about 7, and somebody who needs 2 ends up with 3.

The heat also decides how many letters you are shown, how late they come, how hard the next story is, and whether the aliens bring words that you have not met in this ride. All of it happens in your browser.

## Where does a new story come from?

The browser remembers the words you missed. When the second story ends, it sends the last five, and words you have not met. Then, in `server/story.py`:

1. We choose two of the missed words that must be in the story, from two different old stories if we can. The other missed words and the new ones may join if they fit.
2. Gemma 4 writes four stories at once. We tried Sarvam 105B and DeepSeek too. 105B was the quickest, but its stories were harder to follow.
3. Our code marks where the story first says each word. That is where Dadi will say it in English.
4. Prism says how likely it is that a story makes sense, is well told in its language and ends with a smile. A story with new words is worth more, and so is one with many words to win back. One with an English word in Indian letters is worth half. The best one wins, and if none is good, there is one more try.
5. Prism also checks that each word means the same in its line as the English one. If it does not, Dadi simply says it in her own language.
6. Sarvam Translate writes the English lines, and Bulbul speaks the story as Dadi.

Your answers are judged by our own lists and Prism, as in the other stories. Your missed words stay in your browser. The server gets the words, makes the story and forgets both.

## How does a ride fit into a link?

`?lang=hi&beat=v13h.crow.1b.f.go.lion.3j.2n.rs.n0.….f.b4` is a whole ride, played by voice, with the aliens in the second story before its fourth line, and with hard words. For each stop it has the story, the words that Dadi said in English, the ones you got and your points. Each word is one bit, so a stop takes about ten letters (`web/game/challenge.js`).

A new story is not in our files, and we keep none. So it travels in the link too, packed into about 290 letters. The packer knows our words and old stories, and only writes down what is different. The server signs it, because Bulbul reads out whatever is in there, and Dadi should read nobody's stories but her own. When your friend plays, the server checks the signature, has the story spoken again and forgets it (`server/story.py`).

## How do you get to tell the story?

While a question is open, the browser keeps the last three seconds of your microphone. When Saaras says that your word was right, the piece where you spoke is cut out and kept, and the rest is thrown away. Words that Dadi talked over are only used if there are too few others (`web/game/yours.js`).

After the last word, 3 to 14 seconds of your voice go to `server/yours.py`, together with the name of the story, or the signed one if it was made for you. The server looks up the text itself, puts every English word back into your language, and gives both to Voice Cloning in a single request. If anything fails, the ticket is simply the usual one.

## How does a word sound?

The same shared plan lets one small table spell all ten languages in English letters, and each script only adds its habits: the silent “a” of the north, the “o” of Bengali, and Tamil's க, which is *k* or *g* depending on its neighbours (`web/game/sounds.js`).

## When does Dadi say each word?

The track should break exactly when she says “forest”, but Bulbul sends sound without word timings. So the game looks for the pauses in her voice, matches them to the commas in the line, and shares out the talking between two pauses by the length of the words (`web/game/timing.js`).
