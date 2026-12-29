// The rules of the track and the levels, without a browser. Run with: node --test tests/track.test.mjs
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { sounds, spelled, syllables } from "../web/game/sounds.js";
import { gotAt, read, total, write } from "../web/game/challenge.js";
import { Yours } from "../web/game/yours.js";
import { HARD, Nerve, STOPS, between, choices, fourWords, fresh, harder, paceFor, pick, points, purest, ride, sameRide, stop, visit, wishes } from "../web/game/levels.js";
import { evenly, timing } from "../web/game/timing.js";
import { FAMILY, Track } from "../web/game/track.js";
import { voiceFinder } from "../web/mic.js";

const STEP = 1 / 60;
const track = () => new Track((text) => text.length * 14);
const say = (t, text, piece = 0) => t.words({ piece, words: text.split(" ").map((word) => ({ text: word })) });
const run = (t, seconds, paused) => Array.from({ length: Math.round(seconds / STEP) }, () => t.step(STEP, paused)).flat();

test("the train keeps its distance while Dadi is still talking", () => {
  const t = track();
  say(t, "एक बार की बात है एक कौए को water चाहिए था");
  const crack = t.break({ id: 0, piece: 0, at: 8, english: "water" });
  assert.deepEqual(run(t, 20), []);
  assert.ok(crack.plank.home - t.front >= 329, "it should wait");
});

test("it reaches the crack when the time is up, and hangs there before anyone is lost", () => {
  const t = track();
  say(t, "एक बार की बात है एक कौए को water चाहिए था");
  t.start(t.break({ id: 0, piece: 0, at: 8, english: "water" }), 8);
  assert.deepEqual(run(t, 7.9), []);
  assert.ok(t.crack.plank.x - t.front < 40 && t.front < t.crack.plank.x, "it should be at the edge by now, but not past it");
  assert.deepEqual(run(t, 0.8), []);
  assert.ok(t.tipping > 0.8);
  const [lost] = run(t, 0.2);
  assert.deepEqual([lost.type, lost.who, t.coaches], ["lost", FAMILY.at(-1), FAMILY.slice(0, -1)]);
});

// The word is on the track with 8 seconds to say it, and you speak from one second to another.
const speaking = (from, to) => {
  const t = track();
  say(t, "एक बार की बात है एक कौए को water चाहिए था");
  t.start(t.break({ id: 0, piece: 0, at: 8, english: "water" }), 8);
  return { t, until: (end) => run2(t, end, (now) => now >= from && now <= to && t.hears()) };
};
const run2 = (t, end, each) => {
  const happened = [];
  while (t.now < end) each(t.now), happened.push(...t.step(STEP));
  return happened;
};

test("the clock waits while you are still speaking, and for the word to reach us", () => {
  const { t, until } = speaking(7.6, 9.9);
  assert.deepEqual(until(10.6), [], "she began in time, so nobody falls while she speaks");
  assert.ok(t.tipping > 0.8 && t.tipping < 1.2, "the engine rocks on the edge");
  t.mend({ id: 0, own: "पानी" });
  assert.deepEqual([until(20), t.coaches], [[], FAMILY]);
});

test("but it does not wait for ever, or for words that came long before", () => {
  const talker = speaking(7, 60), early = speaking(1, 6);
  assert.deepEqual([talker.until(10.9).length, talker.until(11.2).length], [0, 1]);
  assert.deepEqual([early.until(8.7).length, early.until(9).length], [0, 1]);
});

test("a voice is told from the noise of the room", () => {
  for (const room of [0.0005, 0.004, 0.03]) {
    const isVoice = voiceFinder(), hears = (level, pieces) => Array.from({ length: pieces }, (_, i) => isVoice(level * (0.9 + (i % 3) * 0.1)));
    assert.ok(!hears(room, 30).slice(3).includes(true), `a room at ${room} is not a voice`);
    assert.ok(!hears(room * 5 + 0.03, 15).includes(false), `a voice in a room at ${room}`);
    assert.ok(!hears(room, 10).includes(true));
  }
});

test("a word found alone turns gold, with a hint silver, and nobody is lost", () => {
  for (const hinted of [false, true]) {
    const t = track();
    say(t, "मुझे idea सूझा");
    const crack = t.break({ id: 0, piece: 0, at: 1, english: "idea" });
    t.start(crack, 6);
    run(t, 2);
    crack.hinted = hinted;
    const plank = t.mend({ id: 0, own: "उपाय" });
    assert.deepEqual([plank.state, plank.text, t.crack], [hinted ? "silver" : "gold", "उपाय", null]);
    assert.equal(run(t, 12).length, 0);
  }
});

test("after a wrong word the train waits a moment, but only once for each question", () => {
  const broken = () => {
    const t = track();
    say(t, "एक बार की बात है एक कौए को water चाहिए था");
    const crack = t.break({ id: 0, piece: 0, at: 8, english: "water" });
    run(t, 15);
    t.start(crack, 6);
    return [t, crack];
  };
  const [t, crack] = broken();
  run(t, 3);
  const left = t.left(crack);
  t.think();
  run(t, 0.6);
  const front = t.front;
  run(t, 1.8);
  assert.ok(Math.abs(t.left(crack) - left) < 0.01, "its clock stands still");
  assert.ok(t.front - front < 3, "and so does the train");
  run(t, 0.2);
  t.think();
  run(t, 1.5);
  assert.ok(t.left(crack) < left - 0.2, "a second wrong word buys no more time");
  assert.equal(run(t, 6).filter(({ type }) => type === "lost").length, 1);
  // The right word lets it go at once
  const [other, open] = broken();
  other.think();
  other.mend({ id: open.id, own: "पानी" });
  run(other, 0.5);
  assert.ok(other.speed > 60);
});

test("when somebody fell off, the train starts again gently", () => {
  const t = track();
  say(t, "एक बार की बात है एक कौए को water चाहिए था और वह बहुत दूर तक उड़ता रहा पर उसे कहीं कुछ भी नहीं मिला और वह बहुत थक गया");
  t.start(t.break({ id: 0, piece: 0, at: 8, english: "water" }), 3);
  while (!t.step(STEP).length);
  let fastest = 0;
  for (let i = 0; i < 90; i++) t.step(STEP), (fastest = Math.max(fastest, t.speed));
  assert.ok(fastest < 160, `it ran at ${Math.round(fastest)}`);
});

test("two cracks are met one after the other, and the second clock rests while someone falls", () => {
  const t = track();
  say(t, "ठंडे pond में रात भर खड़े रहो और prize पाओ");
  const two = [t.break({ id: 1, piece: 0, at: 8, english: "prize" }), t.break({ id: 0, piece: 0, at: 1, english: "pond" })];
  t.start(two[1], 6);
  t.start(two[0], 9);
  assert.equal(t.crack.id, 0, "the nearest comes first");
  assert.deepEqual(run(t, 7).map((e) => e.crack.id), [0]);
  const before = t.left(two[0]);
  run(t, 3, true);
  assert.ok(Math.abs(t.left(two[0]) - before) < 0.01);
  assert.deepEqual(run(t, 3.2).map((e) => e.crack.id), [1]);
});

test("Dadi is never lost: the fifth miss ends the game", () => {
  const t = track();
  const ends = FAMILY.map(() => t.lose({}).type);
  assert.deepEqual(ends, ["lost", "lost", "lost", "lost", "over"]);
  assert.deepEqual(t.coaches, ["dadi"]);
});

test("the train stops at a platform and the next story starts beyond it", () => {
  const t = track();
  say(t, "एक बार की बात है एक कौए को पानी चाहिए था");
  run(t, 3);
  const at = t.arrive();
  run(t, 9);
  assert.ok(t.arrived);
  t.depart();
  say(t, "एक घने जंगल में");
  const [plank] = t.planks;
  assert.ok(plank.home > at + 1000 && t.front < plank.home);
  run(t, 9);
  assert.ok(t.front > at + 1000, "it should be moving again");
});

// The same shape that /api/tales sends
const tales = Object.fromEntries(
  JSON.parse(readFileSync(new URL("../data/tales/hi-IN.json", import.meta.url), "utf-8")).map((t) => {
    const accepts = {}, pure = [];
    const plain = (own) => (own.endsWith("*") && pure.push(own.slice(0, -1)), own.replace("*", ""));
    const lines = t.lines.map((line) =>
      [...line.matchAll(/\{([^|]+)\|([^}]+)\}|[^\s{]+/g)].map(([word, own, english]) => (own ? ((accepts[english] = [own, ...t.also[english]].map(plain)), { text: accepts[english][0], english }) : { text: word })),
    );
    return [t.id, { ...t, lines, accepts, pure }];
  }),
);

const asked = (lines) => lines.map((l) => l.words.flatMap((w) => w.english ?? []));

test("almost every line has a word to win back, wherever a story is told", () => {
  for (const id of Object.keys(tales)) {
    const lines = tales[id].lines.filter((l) => l.some((w) => w.english)).length;
    for (const n of STOPS.keys()) {
      const level = stop(n, id);
      for (let i = 0; i < 40; i++) {
        const words = asked(pick(tales[id], level)), all = words.flat();
        assert.ok(all.length >= Math.min(level.words, lines) && all.length <= level.words, `${id} at stop ${n + 1}: ${all}`);
        assert.ok(words.filter((w) => w.length > 1).length <= level.pairs, id);
        if (level.first) assert.equal(all[0], level.first);
        if (level.last) assert.equal(all.at(-1), level.last);
      }
    }
  }
});

test("a ride tells two old stories and one new one, and it is another ride next time", () => {
  const ids = Object.keys(tales), first = ride(ids, {}, true);
  assert.deepEqual(first.map((s) => s.tale), ["crow", "lion", "tortoise"], "the last one is for when nobody can make up a story");
  assert.deepEqual(first.map((s) => Boolean(s.dream)), [false, false, true]);
  assert.ok(first[0].seconds > first[1].seconds && first[1].seconds > first[2].seconds);
  assert.deepEqual(ride(ids, { crow: 1, lion: 1 }, true).map((s) => s.tale), ["tortoise", "khichdi", "dadi"]);
  assert.deepEqual(ride(["crow", "lion", "tortoise"], { crow: 1, lion: 1, tortoise: 1 }, false).map((s) => s.tale), ["crow", "lion", "tortoise"]);
});

test("words you have not met come first", () => {
  const met = new Set(["empty"]);
  for (let n = 0; n < 20; n++) assert.deepEqual(asked(pick(tales.crow, stop(0, "crow"), met)).flat(), ["water", "garden", "idea", "stones", "hard work"]);
});

test("the voice file, the timing and the buttons fit the line", () => {
  const line = pick(tales.crow, stop(0, "crow"))[0];
  assert.equal(line.voice, "crow-1-water");
  const starts = evenly(line.words, 4);
  assert.ok(starts[0] === 0 && starts.every((s, i) => !i || s > starts[i - 1]) && starts.at(-1) < 4);
  for (const [english, wanted] of [["idea", ["उपाय"]], ["water", ["पानी", "जल"]]]) {
    const buttons = choices(tales.crow, english);
    assert.ok(wanted.every((w) => buttons.includes(w)) && new Set(buttons).size === wanted.length + 2);
  }
});

test("words wait for the pauses in Dadi's voice", () => {
  // Quiet, one second of talking, a pause, two seconds of talking
  const rate = 8000, data = Float32Array.from({ length: 4 * rate }, (_, i) => ((i > 0.5 * rate && i < 1.5 * rate) || i > 2 * rate ? Math.sin(i / 3) : 0));
  const starts = timing([{ text: "जाड़े" }, { text: "रात", pause: true }, { text: "king" }, { text: "अकबर" }, { text: "challenge", pause: true }], { data, rate });
  assert.ok(Math.abs(starts[0] - 0.5) < 0.03 && starts[1] > 0.9 && starts[1] < 1.4, starts.join());
  assert.ok(Math.abs(starts[2] - 2) < 0.03, "king comes right after the comma");
  assert.ok(starts.every((s, i) => !i || s > starts[i - 1]) && starts[4] < 3.2);
});

test("pure Hindi scores double", () => {
  assert.deepEqual([purest(tales.crow, "water"), purest(tales.crow, "idea"), purest(tales.dadi, "moustache")], ["जल", "उपाय", undefined]);
  assert.deepEqual([points(1, false), points(1, true), points(-0.1, false)], [100, 200, 50]);
});

test("every script can be read in English letters", () => {
  const said = { "hi-IN": ["पानी", "paani"], "bn-IN": ["জঙ্গল", "jongol"], "mr-IN": ["सावली", "saavli"], "gu-IN": ["મહેનત", "mahenat"], "pa-IN": ["ਸ਼ਿਕਾਰੀ", "shikaari"], "or-IN": ["ଛାୟା", "chhaaya"], "ta-IN": ["தண்ணீர்", "thanneer"], "te-IN": ["తోట", "thota"], "kn-IN": ["ನೆರಳು", "neralu"], "ml-IN": ["കാട്", "kaadu"] };
  for (const [code, [word, sound]] of Object.entries(said)) assert.equal(spelled(word, code), sound);
  assert.equal(spelled("कड़ी मेहनत", "hi-IN"), "kadi mehnat");
  assert.deepEqual(sounds("पानी", "hi-IN"), ["paa", "ni"]);
});

test("no answer in any language is left without its sound", () => {
  for (const file of readdirSync(new URL("../data/tales", import.meta.url))) {
    const code = file.slice(0, 5), tales = JSON.parse(readFileSync(new URL(`../data/tales/${file}`, import.meta.url)));
    const own = tales.flatMap((t) => [...t.lines.flatMap((l) => [...l.matchAll(/\{([^|}]+)\|/g)].map((m) => m[1])), ...Object.values(t.also).flat()]).map((w) => w.replace("*", ""));
    for (const word of own) {
      assert.match(spelled(word, code), /^[a-z ]+$/, word);
      for (const part of word.split(/[\s-]+/)) assert.equal(sounds(part, code).length, syllables(part, code).length, part);
    }
  }
});

test("a new story is made from words you missed and words you have not met", () => {
  const every = { idea: ["उपाय"], king: ["बादशाह"], song: ["गाना"], river: ["नदी"], rain: ["बारिश"] };
  assert.deepEqual(wishes(["idea", "gone", "king"], new Set(["river", "idea"]), every, () => 0.5), { missed: ["idea", "king"], new: ["song", "rain"] });
  assert.equal(wishes([], new Set(Object.keys(every)), every).new.length, 5, "you know them all, so any will do");
});

test("the more words you know, the less time and help you get", () => {
  const story = { accepts: { king: [], song: [] } }, [first, later, last] = [0, 20, 60].map((known) => fresh(story, paceFor(known)));
  assert.ok(first.words === 2 && first.seconds > later.seconds && later.seconds > last.seconds && first.letters.length > later.letters.length);
});

// ---------- the game follows you ----------

// Somebody who needs so many seconds for each word, for `count` words that usually give `usual` seconds
const plays = (nerve, needs, usual, count) => Array.from({ length: count }, () => {
  const time = nerve.seconds(usual);
  needs < time ? nerve.right(1 - needs / time) : nerve.miss();
  return time;
});

test("a quick player soon has very little time, and a slow one never has less than they need", () => {
  const quick = plays(new Nerve(), 1.8, 10, 4).concat(plays(new Nerve(4), 1.8, 8, 7));
  assert.deepEqual([quick[0], quick.at(-1) < 4], [10, true]);
  assert.ok(quick.every((s, i) => !i || s <= quick[i - 1]), "the time never grows while you are quick");
  for (const needs of [4, 5, 6]) {
    const nerve = new Nerve(), times = [...plays(nerve, needs, 10, 4), ...plays(nerve, needs, 8, 7), ...plays(nerve, needs, 7, 6)], lost = times.filter((time) => time <= needs).length;
    assert.ok(lost <= 3 && times.every((time) => time > 4.4), `${needs} seconds for a word: ${lost} lost of ${times.length}`);
  }
  assert.ok(Math.min(...plays(new Nerve(7), 1, 5, 9)) >= 3, "nobody has to be quicker than this");
});

test("a miss gives you more time for the next word, and takes your streak away", () => {
  const nerve = new Nerve();
  plays(nerve, 1.5, 8, 6);
  const before = nerve.seconds(8);
  assert.equal(nerve.times, 3);
  nerve.miss();
  assert.ok(nerve.seconds(8) > before + 1);
  assert.equal(nerve.times, 1);
  for (let i = 0; i < 9; i++) nerve.miss();
  assert.ok(nerve.seconds(8) < 9.2, "but never all the time in the world");
});

test("the third, the sixth and the tenth right word in a row make your points count more", () => {
  const nerve = new Nerve(), more = Array.from({ length: 12 }, () => nerve.right(0.5));
  assert.deepEqual(more.flatMap((yes, i) => (yes ? [i + 1] : [])), [3, 6, 10]);
  assert.deepEqual([nerve.times, points(1, true, nerve.times), points(1, false)], [4, 800, 100]);
});

test("the letters help beginners, and leave when it is hot", () => {
  assert.deepEqual([0, 1, 2, 3.5, 4, 6].map((heat) => new Nerve(heat).letters([0.4, 0.75]).length), [2, 2, 1, 1, 0, 0]);
});

test("the aliens swallow one after the other, and sooner when you are hot", () => {
  const calm = new Nerve().raid(), hot = new Nerve(7).raid();
  assert.deepEqual([calm[0], hot[0]], [9, 5]);
  for (const times of [calm, hot]) assert.ok(times.every((s, i) => !i || s - times[i - 1] >= 2.2));
  assert.ok(calm.every((s, i) => s > hot[i]) && Math.max(...new Nerve(-1).raid()) < 20);
});

test("a hot player gets the hardest story that they have heard least", () => {
  const ids = Object.keys(tales), route = ride(ids, {}, true), next = harder(route, tales, { crow: 1 });
  assert.deepEqual(next.map((s) => s.tale), ["crow", "khichdi", "tortoise"]);
  assert.deepEqual([next[2].dream, next[1].pairs, route[1].tale], [true, 1, "lion"]);
  assert.equal(harder(route, tales, { crow: 1, khichdi: 1, dadi: 1 })[1].tale, "tortoise", "not one they have just heard");
  const three = Object.fromEntries(["crow", "lion", "tortoise"].map((id) => [id, tales[id]]));
  assert.deepEqual(harder(ride(Object.keys(three), {}, true), three, { crow: 1 }).map((s) => s.tale), ["crow", "tortoise", "lion"], "in the other languages too");
});

test("the hard words are there in every language, and come first in a new story when you are hot", () => {
  for (const file of readdirSync(new URL("../data/tales", import.meta.url))) {
    const old = JSON.parse(readFileSync(new URL(`../data/tales/${file}`, import.meta.url))).flatMap((t) => t.lines.flatMap((l) => [...l.matchAll(/\|([^}]+)\}/g)].map((m) => m[1]))), more = readFileSync(new URL(`../data/more/${file}`, import.meta.url), "utf-8");
    assert.ok(HARD.filter((w) => old.includes(w) || more.includes(`"${w}"`)).length >= 23, file);
  }
  const every = Object.fromEntries(["water", "king", "justice", "song", "courage"].map((w) => [w, [w]]));
  for (let i = 0; i < 20; i++) assert.deepEqual(wishes([], new Set(), every, Math.random, true).new.slice(0, 2).sort(), ["courage", "justice"]);
});

test("every word of a new story is asked", () => {
  const story = { id: "new", accepts: { king: ["बादशाह"], song: ["गाना"] }, pure: [], lines: [[{ text: "एक" }, { text: "बादशाह", english: "king" }], [{ text: "रात" }], [{ text: "गाना", english: "song" }]] };
  const lines = pick(story, fresh(story, 0));
  assert.deepEqual(lines.map(({ voice }) => voice), ["new-1-king", "new-2", "new-3-song"]);
  assert.deepEqual(lines[0].words[1], { text: "king", english: "king", own: ["बादशाह"], pause: undefined });
});

// ---------- a challenge ----------

const dreamt = { id: "new", pass: "Abc-_9", accepts: { king: ["बादशाह"], song: ["गाना"], rain: ["बारिश"] }, pure: [], lines: [] };
// A whole ride: some words asked at each stop, and every third one missed
const played = () => {
  const route = [stop(0, "crow"), stop(1, "khichdi"), fresh(dreamt, 1)];
  const words = route.flatMap((level, n) => asked(level.story ? [{ words: Object.keys(dreamt.accepts).map((english) => ({ english })) }] : pick(tales[level.tale], level)).flat().map((english, i) => ({ english, stop: n, saved: i % 3 !== 1, points: i % 3 !== 1 ? 87 : 0 })));
  return { byVoice: true, route, words };
};

test("a link holds the whole ride, and a friend gets the same words", () => {
  for (let i = 0; i < 50; i++) {
    const mine = played(), link = write(mine, tales), theirs = read(link, tales), route = sameRide(theirs);
    assert.match(link, /^[\w.-]+$/);
    assert.equal(total(theirs), mine.words.reduce((sum, w) => sum + w.points, 0));
    assert.equal(total(theirs, 1), mine.words.filter((w) => w.stop === 0).reduce((sum, w) => sum + w.points, 0));
    for (const n of [0, 1]) {
      const all = mine.words.filter((w) => w.stop === n), again = asked(pick(tales[route[n].tale], route[n])).flat();
      assert.deepEqual(again.sort(), all.map((w) => w.english).sort());
      assert.deepEqual(gotAt(theirs.stops[n], tales[route[n].tale].accepts).sort(), all.filter((w) => w.saved).map((w) => w.english).sort(), "the ticks on the ticket");
      assert.deepEqual([route[n].seconds, route[n].first], [mine.route[n].seconds, mine.route[n].first]);
    }
    assert.ok(route[2].dream && route[2].theirs.pass === "Abc-_9" && route[2].theirs.pace === 1);
    assert.deepEqual(gotAt(theirs.stops[2], dreamt.accepts), ["king", "rain"]);
  }
});

test("the aliens come at the same moment for a friend, and take the same four words", () => {
  const accepts = Object.assign({}, ...Object.values(tales).map((tale) => tale.accepts));
  for (let i = 0; i < 80; i++) {
    const hard = i % 4 > 1, mine = played(), level = 1 + (i % 2), line = 2 + (i % 5), before = mine.words.filter((w) => w.stop < level), four = fourWords(before.map((w) => w.english), before.filter((w) => w.saved).map((w) => w.english), accepts, hard);
    assert.equal(new Set(four).size, 4);
    const asked = (w) => before.find((b) => b.english === w);
    if (hard) assert.ok(four.slice(2).every((w) => !asked(w) && HARD.includes(w)) && four.slice(0, 2).every(asked), "two from this ride first, and then two hard ones");
    else assert.ok(four.filter((w) => !asked(w).saved).length >= 2, "two you missed are among them");
    const theirs = read(write({ ...mine, raid: { level, line, hard, points: 321 } }, tales), tales), first = theirs.stops.slice(0, level), quiet = read(write(mine, tales), tales);
    assert.deepEqual([theirs.visit, theirs.byVoice, quiet.visit], [{ level, line, hard }, true, null]);
    assert.deepEqual(fourWords(first.flatMap((s) => s.asked), first.flatMap((s) => gotAt(s, tales[s.tale].accepts)), accepts, theirs.visit.hard), four);
    assert.deepEqual([1, 2, 3].map((n) => total(theirs, n) - total(quiet, n)), [0, level === 1 ? 321 : 0, 321], "they count for the stop where they came");
  }
  assert.equal(fourWords(["help", "aid", "a", "b", "c", "nothing"], ["help"], { help: ["मदद"], aid: ["सहायता", "मदद"], a: ["1"], b: ["2"], c: ["3"] }).length, 4, "never two with the same answer");
});

test("everybody meets the aliens early in the second story, and after that nobody knows when", () => {
  assert.deepEqual(visit(false), { level: 1, line: 2 });
  const when = Array.from({ length: 400 }, () => [visit(true).level, between(7)].join());
  assert.deepEqual([...new Set(when)].sort(), [1, 2].flatMap((level) => [2, 3, 4, 5, 6].map((line) => `${level},${line}`)), "never before the third line, and never after the last one");
  assert.equal(between(3), null, "too short to be interrupted");
});

test("a link that somebody changed is no challenge", () => {
  const link = write(played(), tales), bits = link.split(".");
  const bad = [null, "", "v", "x" + link.slice(1), bits.slice(0, -1).join("."), link + ".crow.1.1.1.crow.1.1.1", link.replace("crow", "constructor"), link.replace("crow", "cow"), link.replace("v.", "v3."), link.replace("v.", "v30."), link.replace("v.", "v11."), link.replace("v.", "vh."), link.replace("v.", "v12x."), ["v", "crow", "0", "0", "1"].join("."), ["v", "crow", "1", "1", "zzzzz"].join("."), ["v", "crow", "1", "-1", "5"].join("."), ["v", "n3", "abc", "1", "5"].join(".")];
  for (const text of bad) assert.equal(read(text, tales), null, String(text));
  const { route, words } = played();
  assert.equal(write({ byVoice: true, route: [fresh({ ...dreamt, pass: "" }, 0)], words }, tales), null, "a story that cannot travel");
});

// ---------- your own voice ----------

// A word as the microphone hears it: silence, some sound, silence
const says = (yours, tenths, loud, alone = true) => {
  const pieces = [0, 0, ...Array(tenths).fill(loud), 0, 0];
  for (const x of pieces) yours.hear(new Int16Array(1600).fill(x).buffer, x > 0, alone);
};
const samples = (file) => new Int16Array(file.slice(44));

test("your words are cut out of the silence and put in a row", () => {
  const yours = new Yours();
  for (let i = 1; i <= 6; i++) says(yours, 6, i * 100), yours.keep();
  const file = yours.recording(), sound = samples(file), text = (at) => String.fromCharCode(...new Uint8Array(file, at, 4));
  assert.deepEqual([text(0), text(8), new DataView(file).getUint32(24, true), new DataView(file).getUint32(40, true)], ["RIFF", "WAVE", 16000, sound.length * 2]);
  assert.equal(sound.length, 6 * (8 * 1600 + 2400), "each word with a little room around it, and a pause");
  assert.deepEqual([...new Set(sound)], [0, 100, 200, 300, 400, 500, 600]);
});

test("only the word that was right counts, and only if there is enough of your voice", () => {
  const yours = new Yours();
  says(yours, 5, 111), says(yours, 6, 222), yours.keep();
  assert.equal(yours.recording(), null, "one word is too little");
  for (let i = 0; i < 5; i++) says(yours, 6, 222), yours.keep();
  yours.keep();
  assert.ok(!samples(yours.recording()).includes(111), "the wrong try before it is gone");
  assert.equal(yours.words.length, 6, "and silence is no word");
});

test("words that Dadi talked over only help out, and Sarvam never gets more than it takes", () => {
  const yours = new Yours();
  for (let i = 0; i < 3; i++) says(yours, 6, 50, false), yours.keep();
  for (let i = 0; i < 12; i++) says(yours, 6, 80), yours.keep();
  const sound = samples(yours.recording());
  assert.ok(!sound.includes(50) && sound.length <= 14 * 16000);
  yours.words = yours.words.slice(0, 7);
  assert.ok(samples(yours.recording()).includes(50), "better than nothing");
});
