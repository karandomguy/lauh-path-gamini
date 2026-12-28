// The game from the title to the ticket. Dadi tells three stories and slips in
// English words. She makes up the last one on the way.
import { openMic, voiceFinder } from "../mic.js";
import { micTrouble, openLine } from "../talk.js";
import { Aliens, sneak } from "./aliens.js";
import { gotAt, read, send, total, write } from "./challenge.js";
import { EXTRA, Nerve, between, choices, fourWords, fresh, harder, leastHeard, paceFor, pick, points, purest, ride, sameRide, stop, visit, wishes } from "./levels.js";
import { hush, strip, tellAsYou } from "./clip.js";
import { boast, chat, danger, farewell, hud, wind } from "./overlay.js";
import { clamp, mix } from "./pen.js";
import { drawPictures, drawUfo } from "./pictures.js";
import { Sound } from "./sound.js";
import { spelled } from "./sounds.js";
import { ENGLISH, code, languages, more, ours, say as words, tales, text } from "./text.js";
import { evenly, guess, timing } from "./timing.js";
import { $, Question, announce, banner, ear, hideCard, make, offer, printTicket, showCard, trouble, whatIsIn, withSound } from "./stage.js";
import { COACH, ENGINE, FAMILY, PLATFORM, Track } from "./track.js";
import { WORD, World } from "./world.js";
import { Yours } from "./yours.js";

const SLOW = 0.6; // time slows down while someone floats away
const THINK = 10; // seconds Dadi may think of a new story once the train stands still. Then she tells an old one
const HOLD = 45; // Sarvam hangs up after a minute without sound, so in a long pause we do it first

const ruler = document.createElement("canvas").getContext("2d");
const measure = (text) => ((ruler.font = WORD), ruler.measureText(text).width);
const world = new World($("picture")), pictures = [...document.querySelectorAll("#title li canvas")], ufo = document.querySelector("#ufo canvas");
const far = document.body.dataset.voice; // our server, if it is not where the page is
const onlyTaps = () => document.body.classList.contains("taps"); // no server is listening, so there is nobody to talk to

let scene = "title"; // title, card, tell, ask, fall, raid, arrive, ticket
let track, stations, game = null, sound, cheerUntil = 0, loud = 0;
let quietAt = 0; // when the line being spoken now will be over
let warm = 0; // how hot the last ride still is

// What this browser remembers for each language: words you met and missed, the stories you heard and your best score
const mine = (key) => (ours ? `lpg-${key}` : `lpg-${code}-${key}`);
const memory = {
  get(key, other) {
    try {
      return JSON.parse(localStorage.getItem(mine(key))) ?? other;
    } catch {
      return other;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(mine(key), JSON.stringify(value));
    } catch {} // private windows may refuse
  },
};
const met = new Set(memory.get("met", []));
let missed = memory.get("missed", []); // the last one first
const every = Object.assign({}, ...Object.values(tales).map((tale) => tale.accepts), more.accepts), all = Object.keys(every);
const purestOnes = [...Object.values(tales).flatMap((tale) => tale.pure), ...more.pure];
const dreams = () => !onlyTaps(); // Dadi needs our server to make up a story
const rival = read(new URLSearchParams(location.search).get("beat"), tales); // the ride of a friend who sent you this link

// ---------- the story waits for moments, and frame() brings them ----------

let pending = [];
const until = (test) => new Promise((go) => pending.push({ test, go }));
const wait = (seconds, from = track.now) => until(() => track.now >= from + seconds);
function say(voice) {
  const seconds = sound.play(voice);
  quietAt = track.now + seconds;
  return seconds;
}
const quiet = () => until(() => track.now >= quietAt); // nobody interrupts Dadi, not even Dadi
const LEFT = Symbol("the player left this game");
const stay = (mine) => {
  if (game !== mine) throw LEFT;
};

const stationOf = ({ story, tale }) => text.stations[story ? "story" : tale];

function reset(from) {
  const [name, english] = from ? stationOf(from) : text.stations.start;
  track = new Track(measure);
  stations = [{ x: -330, from: -2520, to: 0, name, english, born: -9 }];
  world.clear();
  world.day = from ? from.day[1] : 0.05;
  pending = [];
  cheerUntil = quietAt = 0;
  $("questions").replaceChildren();
  $("questions").hidden = false;
  hush();
  $("ticket").hidden = true;
  hideCard(), banner(), announce(), offer([]), ear.turn(null);
}

function home(problem = "") {
  game?.mic?.close();
  game?.line?.stop();
  game = null;
  reset();
  scene = "title";
  $("title").hidden = false;
  trouble(problem);
  if (rival) dare(), speaks("dadi", "Show them!", 5);
}

// ---------- one game ----------

// The route is a ride with three stops, one more new story, or the ride of a friend.
const newRide = () => (rival ? sameRide(rival) : ride(Object.keys(tales), memory.get("told", {}), dreams()));
async function start(byVoice, from = 0, route = newRide()) {
  await wakeSound();
  trouble("");
  let mic = null;
  if (byVoice) {
    const ways = [...document.querySelectorAll("button")].filter((b) => !b.disabled);
    ways.forEach((b) => (b.disabled = true));
    $("talk").firstChild.textContent = "Looking for your microphone. Say something…";
    try {
      const isVoice = voiceFinder();
      mic = await openMic((piece, level) => {
        loud = level;
        const voice = isVoice(level);
        if (!listening()) return;
        if (voice) track.hears();
        game.line?.hear(piece);
        game.yours?.hear(piece, voice, track.now > quietAt);
      });
    } catch (error) {
      return home(micTrouble(error));
    } finally {
      ways.forEach((b) => (b.disabled = false));
      $("talk").firstChild.textContent = "Play with your voice";
    }
  }
  $("title").hidden = true;
  for (const who of FAMILY) world.people[who].gaze = null;
  document.body.classList.toggle("tapping", !byVoice);
  $("ear").classList.toggle("deaf", !byVoice);
  reset(route[from - 1]);
  const mine = (game = { byVoice, mic, yours: byVoice ? new Yours() : null, line: null, taps: !byVoice, route, from, level: from, told: 0, letters: [], score: 0, words: [], raid: null, sneak: Infinity, asked: 0, openAt: 0, said: null, over: false, praise: [], meaning: [], nerve: new Nerve(Math.max(paceFor(met.size), warm)), badge: { times: 1, was: 1, since: -9 }, calls: 0 });
  mine.visit = rival ? rival.visit : route.length === 3 && !from ? visit(memory.get("aliens", false)) : null;
  if (mine.visit) sound.load("shock").then((voice) => (mine.shock = voice));
  for (let i = 1; i <= 5; i++) sound.load(`praise-${i}`).then((voice) => voice && mine.praise.push(voice));
  sound.load("pure").then((voice) => (mine.pure = voice));
  try {
    for (; game.level < route.length && !game.over; game.level++) {
      if (game.level === 1 && !from && !rival && mine.nerve.hot) route.splice(0, 3, ...harder(route, tales, memory.get("told", {})));
      if (route[game.level].dream) route[game.level] = await dream(mine, route[game.level]);
      if (!route[game.level]) {
        // Nobody can tell your friend's story now, so the race is over the stops before it.
        rival.stops.length = route.length = game.level;
        break;
      }
      await tale(mine, route[game.level]);
      if (game.over) break;
    }
    if (route.length) finish();
    else location.replace(`?lang=${code.slice(0, 2)}`);
  } catch (error) {
    if (error !== LEFT) throw error;
  }
}

// The microphone is only open while a word is waiting.
const listening = () => !halted && ((["tell", "ask"].includes(scene) && track.cracks.length > 0 && track.now > game.openAt) || captured());
const captured = () => scene === "raid" && game.raid.opened !== null && game.raid.open.length > 0;

function connect(path, onMessage, first) {
  const mine = game, call = ++mine.calls;
  mine.redial = () => connect(path, onMessage, first);
  const opening = openLine({
    path,
    onMessage: (news) => game === mine && onMessage(news),
    onEnd({ error }) {
      if (game !== mine || scene === "ticket" || call !== mine.calls) return; // an old call
      if (mine.asked) carryOn(mine);
      else home(error);
    },
  });
  return opening.then((line) => (first && line?.tell(first), line));
}

const hangUp = (mine) => (mine.calls++, mine.line?.stop(), (mine.line = null));

// The line broke in the middle of a story. That should not cost you the game, so you finish it with taps.
function carryOn(mine) {
  mine.mic?.close();
  Object.assign(mine, { line: null, byVoice: false, taps: true });
  document.body.classList.add("tapping");
  $("ear").classList.add("deaf");
  banner(text.cantHear, "Can't hear you any more. Tap the words!");
  wait(3).then(() => banner());
  if (track.cracks.length) yourTurn();
  offerTaps();
}

async function tale(mine, level) {
  const { story = tales[level.tale] } = level, isNew = Boolean(level.story);
  sound.own = story.voices ?? {};
  const lines = pick(story, level, met), voices = lines.map(({ voice }) => sound.load(voice));
  Object.assign(game, { story, letters: level.letters, day: level.day, told: 0, lostHere: 0 });
  scene = "card";
  ear.turn(null);
  const asked = lines.map(({ words }) => words.filter((w) => w.english).length), rule = Math.max(...asked) > 1 ? "Now two words can come at once!" : level.rule;
  const rules = level.theirs ? [["Same", "The story your friend got"]] : isNew ? whatIsIn(story) : rule ? [["New", rule]] : [];
  if (lastStop(mine) && missing().length) rules.push(["Bring back", `${names(missing())}, if nobody falls off now`]);
  showCard({
    name: isNew && !level.theirs ? "Made for you just now" : whichStop(mine), title: story.title, english: story.english,
    rules,
    task: `${text.called.dadi} will slip in ${asked.reduce((a, b) => a + b)} English words. The quicker you are, the faster the train!`,
  });
  sound.load(`title-${story.id}`).then((voice) => scene === "card" && say(voice));
  if (mine.visit?.level === mine.level) mine.wanted = wanted(mine);
  const path = `/ws/tale?${new URLSearchParams({ id: story.id, language: code, words: isNew ? Object.keys(story.accepts) : "", also: mine.visit?.level === mine.level ? [...new Set([...mine.wanted.four, ...mine.wanted.asked])] : "" })}`;
  const opening = game.byVoice ? connect(path, hear, isNew && { type: "story", lines: story.says }) : null; // the server has not kept a new story
  await wait(rule || isNew ? 5 : 3.6);
  await Promise.race([voices[0], wait(5)]);
  game.line = await opening;
  stay(mine);
  hideCard();
  sound.whistle();
  if (track.station !== null) track.depart();

  const comes = mine.visit?.level === mine.level ? (mine.visit.line ??= between(lines.length)) : null;
  for (const [i, line] of lines.entries()) {
    if (i === comes) await aliens(mine, i);
    if (i === 3 && !mine.level && mine.visit) mine.sneak = track.now;
    const cracks = await tell(mine, line, i, voices[i], level);
    if (cracks.length) await answers(mine, cracks, level);
    if (game.over) return;
    game.told = (i + 1) / lines.length;
  }
  const next = mine.route[mine.level + 1];
  if (next?.dream) mine.idea = idea(next); // while the train rolls in
  hangUp(mine);
  if (mine.level === mine.route.length - 1) mine.clip = asYou(mine); // ready by the time you see the ticket
  if (!isNew) memory.set("told", { ...memory.get("told", {}), [level.tale]: (memory.get("told", {})[level.tale] ?? 0) + 1 });
  await pullIn(mine, stationOf(level));
}

const lastStop = ({ level, route }) => level === route.length - 1;
const missing = () => FAMILY.filter((who) => !track.coaches.includes(who));
const names = (some) => some.map((who) => text.called[who]).join(", ").replace(/, ([^,]+)$/, " and $1");

const whichStop = ({ level, route }) => (route.length > 1 ? `Stop ${level + 1} of ${route.length}` : "One more story");

// The last story is made on the way, from the words you have just missed.
async function dream(mine, level) {
  scene = "card";
  ear.turn(null);
  Object.assign(mine, { day: level.day, told: 0 });
  const { theirs } = level;
  showCard({
    name: whichStop(mine), title: theirs ? "" : text.thinking, english: `${text.called.dadi} ${theirs ? "remembers" : "is making up"} a story…`, thinking: true, rules: [],
    task: theirs ? "She made it up for your friend." : missed.some((w) => every[w]) ? "It is made from the words you missed." : "It is made from words you have not met yet.",
  });
  const [story] = await Promise.all([Promise.race([mine.idea ?? idea(level), wait(THINK).then(() => null)]), wait(2)]);
  stay(mine);
  if (theirs) return story && { ...fresh(story, theirs.pace), theirs };
  if (!story) return level.tale ? { ...level, dream: false } : stop(2, leastHeard(Object.keys(tales), memory.get("told", {}))[0]);
  keep(null);
  return fresh(story, paceFor(met.size));
}

// Dadi speaks a line, and each word flies to the track as she says it.
async function tell(mine, { words }, piece, loading, level) {
  scene = "tell";
  mine.meaning = inEnglish(mine.story.meaning[piece], words);
  ear.turn("listen", copies(mine.meaning));
  const voice = await Promise.race([loading, wait(4).then(() => null)]);
  await quiet();
  stay(mine);
  const seconds = voice?.duration ?? guess(words), starts = voice ? timing(words, { data: voice.getChannelData(0), rate: voice.sampleRate }) : evenly(words);
  const began = track.now, cracks = [];
  say(voice);
  for (const [at, { english, own }] of words.entries()) {
    await wait(starts[at], began);
    track.words({ piece, words: words.slice(0, at + 1) }, world.mouth(track));
    sound.knock();
    if (english) cracks.push(crack({ id: game.asked++, piece, at, english, own }, english === level.first));
  }
  await wait(seconds, began);
  return cracks;
}

// The line in English, for people who cannot follow the story yet. The words Dadi says in English stand out.
const inEnglish = (line, words) => line.split(/[{}]/).map((bit, i) => (i % 2 && words.some((w) => w.english === bit) ? make("s", "", bit) : bit));
const copies = (nodes) => nodes.map((node) => node.cloneNode?.(true) ?? node);

function crack(about, guide = false) {
  const broken = track.break({ ...about, guide });
  broken.question = new Question(about.english, about.own?.[0]);
  world.shake = 0.7;
  sound.crack();
  game.said = { english: about.english, since: track.now };
  game.openAt = track.now + 0.3; // after Dadi has finished the word
  game.line?.tell({ type: "ask", id: about.id, english: about.english });
  if (guide) broken.question.reveal(99);
  yourTurn(guide && game.byVoice ? [`Say “${spelled(about.own[0], code)}” out loud!`] : null);
  offerTaps();
  return broken;
}

function yourTurn(hint) {
  const what = game.byVoice || !track.cracks.length ? `Say it in ${ENGLISH}!` : `Tap the ${ENGLISH} word for “${track.cracks[0].english}”!`;
  ear.turn(game.byVoice ? "speak" : "tap", hint ?? [what, make("small", "", ...copies(game.meaning))]);
}

// The clock runs until every word is settled. How long that is depends on how quick you have been.
async function answers(mine, cracks, level) {
  const guide = cracks.find((c) => c.guide), { nerve } = mine;
  mine.letters = nerve.letters(level.letters);
  scene = "ask";
  game.asking = track.now;
  if (guide) {
    // The very first word waits for you, however long it takes.
    const since = track.now;
    await until(() => !track.cracks.length || track.now > since + 9);
    if (track.cracks.length && game.byVoice) {
      game.taps = true; // the microphone may be the problem, so let them tap
      offerTaps();
      banner(text.cantHear, "Can't hear you? Tap the word.");
      await until(() => !track.cracks.length);
      game.taps = false;
    }
    await until(() => !track.cracks.length);
    sound.load("first").then((voice) => say(voice));
    banner(text.firstDone, "Well done! That's the whole game.");
    await wait(2.4);
    await quiet();
    banner(text.noWait, "From now on, the train won't wait.");
    wait(2).then(() => banner());
  } else {
    cracks.forEach((c, i) => track.cracks.includes(c) && track.start(c, nerve.seconds(level.seconds) + i * (nerve.hot ? EXTRA - 1 : EXTRA)));
    await until(() => game.over || (scene !== "fall" && !track.cracks.length));
    if (!game.over) await wait(nerve.hot ? 0.45 : 0.9);
  }
  stay(mine);
  cracks.forEach((c) => c.question.remove());
}

function offerTaps() {
  if (scene === "raid") return offerRescue();
  const next = game.taps && track.cracks[0];
  if (!next?.own) return offer([]);
  offer(choices(game.story, next.english), (word) => {
    if (next.own.includes(word)) return right({ id: next.id, own: word }), true;
    const [means] = Object.entries(game.story.accepts).find(([, own]) => own.includes(word));
    ear.wrong(word, `means “${means}”`, `Not “${next.english}”. Tap another one!`);
    sound.wrong();
    return false;
  });
}

// ---------- answers ----------

// In a silent room Saaras sometimes hears a “yes”. A single word is only yours if there was a voice as well.
const nobody = (text) => track.spoke > -Infinity && track.now - track.spoke > 2.5 && !text.trim().includes(" ");

function hear(news) {
  if (!game || (news.type === "heard" && nobody(news.text))) return;
  if (news.type === "heard") game.heard = news;
  if (news.type === "right") return game.yours?.keep(), right(news);
  if (news.type === "wrong" && news.means) return lesson(news);
  if (captured()) return alienNews(news);
  // While Dadi is still talking, what we hear may be her own voice from the speakers.
  if (scene !== "ask" || !track.cracks.length) return;
  if (news.type === "heard") return ear.heard(news.text);
  if (track.now < game.asking + 1) return;
  if (news.type === "english") ear.wrong(news.text, "is English", `Say it in ${ENGLISH}!`), sound.wrong();
  if (news.type === "wrong") ear.wrong(news.text, "", "Not that. Try again!"), sound.wrong();
}

// What the wrong word means. If you were quicker than Dadi, it waits until she has finished.
async function lesson({ own, means, by }) {
  const mine = game, [open] = track.cracks, { heard } = mine;
  if (!open) return;
  await until(() => scene === "ask" && track.now > mine.asking + 1);
  if (game !== mine || track.cracks[0] !== open || mine.heard !== heard) return;
  ear.wrong(own, `(${spelled(own, code)}) means “${means}”`, `Not “${open.english}”. Try again!`);
  if (by) ear.by("Sarvam 105B", "knows this word");
  sound.wrong();
}

function right({ id, own, by }) {
  if (scene === "raid") return rescue({ id, own, by });
  const open = track.cracks.find((c) => c.id === id);
  if (!open) return;
  const best = bestFor(open.english), pure = own === best || game.story.pure.includes(own);
  const more = rightAgain(open.guide ? 0.5 : track.left(open)), gained = points(open.guide ? 0 : track.left(open), pure, game.nerve.times), plank = track.mend({ id, own });
  game.score += gained;
  game.words.push({ english: open.english, own, pure: pure ? own : best, saved: true, points: gained, stop: game.level });
  met.add(open.english);
  memory.set("met", [...met]);
  remember(open.english, true);
  // Pure Hindi scores double. If your word was an everyday one, you see the pure one for next time.
  const thanks = { prism: `New to ${text.called.dadi}! Sarvam Prism says it fits`, "105b": "Sarvam 105B understood you" }[by];
  open.question.close(pure ? "right pure" : "right", own, pure ? `Pure ${ENGLISH}! Double points` : thanks || (best && `Even purer: ${best} (${spelled(best, code)})`));
  world.sparkle(plank, plank.state === "gold" ? ["#ffd048", "#fff3c0", "#ff9d2e"] : ["#e3eaee", "#ffffff", "#9fb4c2"]);
  if (pure) world.sparkle(plank, ["#ff8a1f", "#ffc629", "#e8407a", "#fff3c0"], 70);
  world.float(plank, `+${gained}`);
  sound.gold();
  cheerUntil = track.now + 1.6;
  if (game.byVoice) ear.fly(own, world.place(plank.home + plank.width / 2, 27));
  if (!track.cracks.length) {
    game.line?.tell({ type: "rest" });
    ear.turn(null);
    // Dadi praises you, unless she is still in the middle of a sentence. When it is hot, only now and then.
    if (scene === "ask" && !open.guide && (more || !game.nerve.hot || (pure && game.pure))) praise(pure);
  } else yourTurn(game.byVoice ? ["One more to go!"] : null);
  offerTaps();
}

// Every right word in a row counts. The third one doubles your points, and somebody on the train tells you.
function rightAgain(left) {
  const { nerve } = game, more = nerve.right(left);
  if (!more) return false;
  game.said = null;
  sound.more(nerve.times);
  speaks(track.coaches.includes("chintu") && !world.narrow ? "chintu" : "dadi", `${nerve.row} in a row! ×${nerve.times} points!`, 2);
  return true;
}

// The long praise is for your first pure word. After that a short one keeps the train moving.
function praise(pure) {
  say((pure && game.pure) || game.praise[Math.floor(Math.random() * game.praise.length)]);
  if (pure) game.pure = null;
}

const bestFor = (english) => purest(game.story, english) ?? "";
const remember = (english, knew) => memory.set("missed", (missed = [...(knew ? [] : [english]), ...missed.filter((w) => w !== english)]));

// ---------- losing someone ----------

async function fall({ crack: missed, who, tail }) {
  const mine = game, before = scene, { english, own: [own] } = missed, began = track.now;
  scene = "fall";
  game.lostHere++;
  settle(missed);
  ear.turn(null), banner();
  $("questions").hidden = true; // the announcer needs the place
  world.drop(who, tail, english);
  sound.lost();
  const name = text.called[who];
  announce(make("s", "", english), " is ", make("b", "", `${own} (${spelled(own, code)})`), `. Too late! ${name} fell off!`);
  await wait(0.45);
  sound.chime();
  await wait(0.35);
  for (const loading of missed.voices ?? []) {
    const voice = await Promise.race([loading, wait(0.8).then(() => null)]);
    if (voice && game === mine) await wait(say(voice) * SLOW);
  }
  await wait(2.1, began);
  if (game !== mine) return;
  announce();
  $("questions").hidden = false;
  missed.question.remove();
  scene = before;
  if (track.cracks.length) yourTurn();
  offerTaps();
}

function settle(missed) {
  offer([]);
  game.line?.tell({ type: "lost", id: missed.id });
  game.words.push({ english: missed.english, own: missed.own[0], pure: bestFor(missed.english), saved: false, points: 0, stop: game.level });
  remember(missed.english, false);
  game.nerve.miss();
  missed.question.close("missed");
}

function over({ crack: missed }) {
  game.over = true;
  settle(missed);
  sound.lost();
  world.shake = 1;
}

// ---------- the aliens ----------

// The words from the stops before this one, and which of them you got. In a challenge we go by what your friend did.
function soFar(level) {
  const all = game.words.filter((w) => w.stop < level), stops = rival?.stops.slice(0, level) ?? [];
  if (!rival) return { asked: all.map((w) => w.english), saved: all.filter((w) => w.saved).map((w) => w.english) };
  return { asked: stops.flatMap((s) => s.asked), saved: stops.flatMap((s) => gotAt(s, tales[s.tale].accepts)) };
}

// The four words they will ask for. If you are hot, two of them are hard ones. In a challenge they are your friend's.
function wanted({ level, nerve }) {
  const { asked, saved } = soFar(level), hard = rival ? rival.visit.hard : nerve.hot;
  return { asked, hard, four: fourWords(asked, saved, every, hard) };
}

// In the middle of a story everybody but Dadi is taken. All four words are open at once.
async function aliens(mine, line) {
  const { asked, four, hard } = mine.wanted;
  if (four.length < 4 || (mine.byVoice && !server.aliens)) return;
  ear.turn(null), banner(), offer([]);
  scene = "raid";
  mine.said = null;
  const ship = (mine.raid = new Aliens(track, FAMILY.slice(1).reverse().map((who, i) => ({ who, id: mine.asked++, english: four[i], own: every[four[i]] })), { level: mine.level, line, hard }));
  ship.asked = [...new Set([...asked, ...four])];
  memory.set("aliens", true);
  sound.ship();
  await wait(0.35);
  stay(mine);
  const cry = say(mine.shock); // “Arey baap re!”, or what a grandmother says in your language
  world.shake = 0.5;
  speaks("dadi", text.shock[1], 1.9);
  await wait(Math.max(1.5, cry - 0.2));
  stay(mine);
  ship.lift();
  sound.beam();
  world.shake = 0.8;
  ship.says("Hello! Nice family. We take!", 2.2);
  ear.turn("listen", ["Aliens! They only know English.", make("small", "", `Say each word in ${ENGLISH} to break its beam.`)]);
  await wait(2.9);
  stay(mine);
  askAliens(mine);
  ship.start(mine.nerve.raid());
  if (mine.byVoice) ear.turn("speak", [`Say them in ${ENGLISH}!`, make("small", "", "Any order, but the red one goes first!")]);
  offerTaps();
  await until(() => !ship.open.length && ship.full);
  stay(mine);
  offer([]), ear.turn(null);
  const taken = ship.riders.filter((r) => r.taken !== null);
  if (taken.length) await tookSome(ship, taken);
  else {
    await wait(0.7);
    ship.says(`RUN! They speak ${ENGLISH}!`, 1.8);
    sound.gold();
    cheerUntil = track.now + 2.4;
    await wait(1.1);
  }
  ship.leave();
  sound.away();
  await until(() => !world.landing.length);
  await wait(taken.length ? 0.9 : 0.5);
  stay(mine);
  banner();
  scene = "tell";
  speaks("dadi", "Now, where was I?", 1.8);
  await wait(1.5);
  stay(mine);
}

// Time is up for one of them. You see the word, and then the ship swallows that person. The others are still waiting.
function swallowed({ id, who, english }) {
  game.line?.tell({ type: "lost", id });
  remember(english, false);
  game.nerve.miss(1);
  game.raid.says(`Yum! ${text.called[who]}!`, 1.2);
  sound.gulp();
  world.shake = 0.6;
  offerTaps();
}

// The ship takes them along. But nobody can stand them all for long.
async function tookSome(ship, taken) {
  ship.says("Bye bye!", 1.2);
  await wait(0.9);
  const back = [...taken].slice(0, Math.max(0, 2 - (track.coaches.length + world.landing.length - 1)));
  if (!back.length) return;
  ship.says("Too much talking! Take back!", 1.8);
  banner("", `The aliens can't stand ${names(back.map(({ who }) => who))}. Back you go!`);
  const { x, y } = ship.ship(world);
  back.forEach(({ who }, i) => world.land(who, x - i * 60, y + 30));
  sound.gold();
  await wait(1.5);
}

const askAliens = (mine) => mine.line?.tell({ type: "aliens", words: mine.raid.open.map(({ id, english }) => ({ id, english })) });

function alienNews(news) {
  if (news.type === "heard") return ear.heard(news.text);
  if (news.type === "english") ear.wrong(news.text, "is English", "The aliens understand that!");
  if (news.type === "wrong") ear.wrong(news.own || news.text, news.means ? `means “${news.means}”` : "", "Not that one. Keep going!");
  sound.wrong();
}

function rescue({ id, own, by }) {
  const ship = game.raid, rider = ship.free(id, own);
  if (!rider) return;
  rightAgain(rider.left);
  const pure = own === purest({ accepts: every, pure: purestOnes }, rider.english), gained = (rider.gained = points(rider.left, pure, game.nerve.times));
  game.score += gained;
  ship.points += gained;
  if (!game.words.some((w) => w.english === rider.english && w.saved)) game.words.push({ english: rider.english, own, pure: own, saved: true, points: gained, stop: "raid" });
  met.add(rider.english);
  memory.set("met", [...met]);
  remember(rider.english, true);
  if (game.byVoice) ear.fly(own, ship.spot(rider, world));
  offerTaps();
}

// Your word has reached the beam.
function broke({ said }) {
  sound.zap();
  world.shake = 0.5;
  if (game.raid.open.length) game.raid.says(`What is “${spelled(said, code)}”?!`, 1.5);
}

function offerRescue() {
  const ship = game.raid, next = (ship.aim = (game.taps && captured() && ship.open[0]) || null);
  if (!next) return offer([]);
  ear.turn("tap", [`“${next.english}” in ${ENGLISH}? Quick!`]);
  const ride = Object.fromEntries(ship.asked.map((w) => [w, every[w]]));
  offer(choices({ accepts: ride, pure: purestOnes }, next.english), (word) => {
    if (next.own.includes(word)) return rescue({ id: next.id, own: word }), true;
    const [means] = Object.entries(ride).find(([, own]) => own.includes(word));
    ear.wrong(word, `means “${means}”`, `Not “${next.english}”. Tap another one!`);
    sound.wrong();
    return false;
  });
}

// ---------- platforms ----------

async function pullIn(mine, [name, english]) {
  if (game.over) return;
  const at = track.arrive();
  scene = "arrive";
  ear.turn(null);
  banner();
  stations.push({ x: at + 560, from: at, to: at + PLATFORM, name, english, born: track.now });
  sound.whistle(1.3);
  await until(() => track.arrived);
  stay(mine);
  sound.bell(2);
  if (!game.lostHere) {
    // Nobody fell off in this level, so one of the missing may come back. At the last stop all of them do.
    const back = missing().slice(0, lastStop(mine) ? FAMILY.length : 1), [who] = back;
    if (who) {
      back.length > 1 ? banner(text.noneFell, `Nobody fell off, so ${names(back)} are back!`) : banner(`${text.noneFell} ${text.back[who]}`, `Nobody fell off, so ${text.called[who]} is back!`);
      back.forEach((one) => world.land(one));
      await until(() => !world.landing.length);
      sound.gold();
    } else banner(text.noneFell, `Nobody fell off!${lead()}`);
    cheerUntil = track.now + 1.8;
  } else banner(words("arrived", { place: name }), `Welcome to ${english[0] + english.slice(1).toLowerCase()}${lead(".")}`);
  await wait(rival ? 2.6 : 1.7);
  stay(mine);
  banner();
}

// The last story in your own voice, if you said enough words for that
const asYou = ({ yours, story }) => yours?.recording() && tellAsYou(yours, story, far ?? "");

// How you are doing against your friend, at the end of a stop
function lead(stop = "") {
  if (!rival) return "";
  const ahead = game.score - total(rival, game.level + 1);
  return `${stop} ${ahead > 0 ? `You are ${ahead} points ahead!` : ahead < 0 ? `Your friend is ${-ahead} points ahead.` : "You and your friend are level."}`;
}

// ---------- the ticket ----------

function finish() {
  const mine = game, won = !mine.over, { score, level, words: answered, byVoice, route } = mine, { story } = route.at(-1), alone = route.length === 1;
  const best = alone || rival ? 0 : Math.max(score, memory.get("top", 0));
  if (best) memory.set("top", best);
  game.mic?.close();
  hangUp(game);
  track.cracks = [];
  scene = "ticket";
  warm = mine.nerve.heat / 2; // one more story begins where you are
  $("questions").replaceChildren();
  banner(), announce(), offer([]), ear.turn(null);
  won ? sound.home() : sound.bell(3);
  const clip = mine.clip ?? asYou(mine);
  const again = [[rival && score <= total(rival) ? "Try again" : "Play again", () => start(byVoice)]];
  if (!won && !rival && (level || alone)) again.push(["This story again", () => start(byVoice, level, route), true]);
  else again.push(["Home", () => home(), true]);
  // A word you missed first and got later is yours now. Your friend's link does not say who got the hard ones from the aliens.
  const words = [...new Map(answered.filter((w) => !rival || w.stop !== "raid" || answered.some((o) => o !== w && o.english === w.english)).map((w) => [w.english, w])).values()];
  const cheer = won && story && !rival && progress(story, answered.filter((w) => w.saved && w.stop === level - 1).map(({ english }) => english));
  printTicket({ won, name: whichStop(mine), score, best, words, known: all.filter((w) => met.has(w)).length, all: all.length, cheer }, again, {
    clip: clip && strip(clip, mine.story, () => speaks("dadi", "That is you!", 3)),
    another: dreams() && !rival && (() => start(byVoice, 0, [{ day: route.at(-1).day, dream: true }])),
    challenge: won && challenge(mine),
    rival: rival && { score: total(rival), got: rival.stops.flatMap((stop, n) => gotAt(stop, (route[n]?.story ?? tales[stop.tale])?.accepts ?? {})) },
  });
  // Dadi never gives up on you.
  if (!won) wait(1.8).then(() => game === mine && speaks("dadi", "Come, one more try!", 4));
}

// The button that sends this ride to a friend. If they sent theirs and you did better, you send yours back.
function challenge({ byVoice, route, words, score, from, raid }) {
  const ride = !from && (!rival || score > total(rival)) && write({ byVoice, route, words, raid }, tales);
  if (!ride) return null;
  const same = "Same stories, same words.", said = rival ? `You got ${total(rival)}, I got ${score}! ${same} Your turn.` : `I got ${score} points in ${ENGLISH} on Lauh Path Gamini. ${same} Can you beat me?`;
  return () => send(said, `${location.origin}${location.pathname}?lang=${code.slice(0, 2)}&beat=${ride}`);
}

function speaks(who, words, long = 2) {
  world.chat = { who, words, long, since: track.now };
}

// The words you missed before and know now, and the new ones
function progress({ again, fresh }, saved) {
  const back = again.filter((w) => saved.includes(w)).length, more = fresh.filter((w) => saved.includes(w)).length;
  const which = back < again.length ? `${back} of the ${again.length} words` : { 1: "the word", 2: "both words" }[back] ?? `all ${back} words`;
  const news = more > 1 ? `${more} new ones` : "a new one";
  if (back) return `You got ${which} you missed before${more ? `, and ${news}` : ""}!`;
  return more ? `You got ${more > 1 ? `${more} new words` : "a new word"}!` : "";
}

// ---------- a new story ----------

// One that came too late waits in this browser for the next time, unless you know its words by then.
let next = memory.get("next", null), writing = null;
if (!next?.fresh) next = null;
function keep(story) {
  next = story;
  memory.set("next", story);
}

const ask = (what) => fetch(`${far ?? ""}/story?${new URLSearchParams({ language: code, ...what })}`, { method: "POST", signal: AbortSignal.timeout(30000) })
  .then((reply) => (reply.ok ? reply.json() : null))
  .catch(() => null); // no story today, so she tells an old one

// A new one, or the one that your friend got
const idea = ({ theirs }) => (theirs ? retell(theirs) : think());
const retell = async (theirs) => (theirs.story ??= dreams() ? await ask({ same: theirs.pass }) : null);

async function think() {
  const last = missed.find((w) => every[w]);
  if (next && (!last || next.again.includes(last))) return next;
  writing ??= ask(wishes(missed, met, every, Math.random, game?.nerve.hot)).then((story) => ((writing = null), story && keep(story), story));
  return writing;
}

// ---------- every frame ----------

function clocks() {
  for (const open of track.cracks) {
    if (open.since === null || open.time === Infinity) continue;
    const left = track.left(open), passed = 1 - left;
    open.question.time(left);
    if (open.question.reveal(game.letters.filter((f) => passed >= f).length)) (open.hinted = true), sound.letter();
    if (left < 0.45 && !open.voices) {
      // Ask for the announcement now, so it is ready if it is needed.
      const means = sound.load(`means-${open.english.replaceAll(" ", "_")}`);
      open.voices = track.coaches.length > 1 ? [means, sound.load(`gone-${track.coaches.at(-1)}`)] : [means];
    }
    const second = Math.ceil(left * open.time);
    if (left < 0.42 && second >= 0 && second !== open.second) (open.second = second), sound.tick();
  }
}

function moods() {
  const { crack: near, coaches } = track, left = near ? track.left(near) : 1, last = coaches.at(-1);
  for (const who of coaches) {
    const person = world.people[who], dadi = who === "dadi";
    if (track.now < cheerUntil || (scene === "ticket" && !game?.over) || (scene === "title" && world.chat?.who === who && track.now - world.chat.since < 1.3)) person.mood = "cheer";
    else if (scene === "ticket" && dadi && world.chat) person.mood = "calm";
    else if (scene === "fall" || scene === "ticket") person.mood = "cry";
    else if (dadi && game?.said && track.now - game.said.since < 2.6) person.mood = "proud";
    else if (dadi && scene === "tell") person.mood = "tell";
    else if (dadi && scene === "raid") person.mood = "shout";
    else if (near) person.mood = left < 0.42 && who === last && !dadi ? "cry" : dadi && left > 0.42 ? "calm" : "worry";
    else person.mood = "calm";
  }
}

let before = performance.now(), halted = false, lostTime = 0;

function halt(on) {
  if (on === halted || (on && (!game || scene === "ticket"))) return;
  const mine = game;
  halted = on;
  $("paused").hidden = !on;
  document.body.classList.toggle("halted", on);
  on ? sound.context.suspend() : sound.context.resume();
  clearTimeout(mine.hold);
  if (on && mine.line) mine.hold = setTimeout(() => (hangUp(mine), (mine.hungUp = true)), HOLD * 1000);
  else if (!on && mine.hungUp) callBack(mine);
}

// After a long pause we call again, and ask about the words that are still open.
async function callBack(mine) {
  mine.hungUp = false;
  mine.line = await mine.redial();
  if (game !== mine) return;
  if (captured()) askAliens(mine);
  for (const { id, english } of track.cracks) mine.line?.tell({ type: "ask", id, english });
}

function frame(now) {
  const step = now - before;
  before = now;
  $("pause").hidden = !game || halted || scene === "ticket";
  if (halted) return (lostTime += step), requestAnimationFrame(frame);
  const real = Math.min(0.05, step / 1000), t = (now - lostTime) / 1000;
  world.keepUp(real * 1000);
  for (const event of track.step(real * (scene === "fall" ? SLOW : 1), scene === "fall")) event.type === "over" ? over(event) : fall(event);
  if (game) clocks();
  const due = pending.filter(({ test }) => test());
  pending = pending.filter((p) => !due.includes(p));
  for (const { go } of due) go();

  if (game) world.day += ((scene === "raid" ? 0.8 : mix(...game.day, scene === "ticket" || scene === "arrive" ? 1 : game.told)) - world.day) * Math.min(1, real * 1.2);
  moods();
  if (scene === "raid") game.raid.step(world, broke, swallowed);
  if (game && game.nerve.times !== game.badge.times) game.badge = { times: game.nerve.times, was: game.badge.times, since: track.now };
  world.voice += (clamp(game?.byVoice && listening() ? loud * 9 : 0.3) - world.voice) * Math.min(1, real * 9);
  if (scene === "ticket" && !game?.over) world.celebrate(track.coaches.length, real);
  world.move(track, real * (scene === "fall" ? SLOW : 1));
  const platform = ["title", "ticket", "arrive"].includes(scene) || (scene === "card" && !track.planks.length);
  world.look(track, real, scene === "fall" ? "fall" : platform ? "platform" : scene === "ask" || scene === "raid" ? scene : "run", { title: 0.46, card: 0.5, ticket: 0.6 }[scene] ?? 0.72);

  world.draw(track, t, stations);
  if (game && ["tell", "ask", "raid"].includes(scene)) wind(world.c, world, track.travelled, track.speed, game.nerve.heat);
  if (scene === "raid") game.raid.draw(world.c, world, t);
  else if (game) sneak(world.c, world, track.now - game.sneak, t);
  chat(world.c, world, track);
  if (scene === "title") {
    drawPictures(pictures, t, solvedAt === null ? null : t - solvedAt);
    drawUfo(ufo, t);
    gaze();
  }
  if (game) {
    danger(world.c, world, scene === "raid" ? (game.raid.open.length ? game.raid.left : 1) : track.crack ? track.left(track.crack) : 1, t);
    hud(world.c, world, track, { score: game.score, badge: game.badge, beat: rival && total(rival), route: { at: game.level + (scene === "arrive" || scene === "ticket" ? (game.over ? game.told : 1) : game.told), stops: game.route.length } }, t);
    if (game.said) boast(world.c, world, track, game.said);
    farewell(world.c, world);
    ear.level(clamp(loud * 7));
  }
  sound?.chuff(track.travelled, track.speed);
  requestAnimationFrame(frame);
}

// ---------- the title ----------

// A friend sent this ride. Instead of the languages, the score to beat: the link has the language already.
function dare() {
  document.body.classList.add("challenged");
  $("rival").hidden = $("own").hidden = false;
  $("own").href = `?lang=${code.slice(0, 2)}`;
  $("rival").replaceChildren(make("b", "", String(total(rival))), make("span", "", "Can you beat your friend?", make("small", "", `Same stories, same words. They played ${rival.byVoice ? "by voice" : "with taps"}.`)));
}

// The words on the title board, and the languages to choose from
for (const place of document.querySelectorAll("[data-text]")) place.textContent = text[place.dataset.text];
$("languages").replaceChildren(...languages.map((l) => Object.assign(make("a", l.code === code ? "chosen" : "", l.english), { href: `?lang=${l.code.slice(0, 2)}`, title: l.name })));

$("talk").onclick = () => start(true);
$("tap").onclick = () => start(false);
$("pause").onclick = () => halt(true);
$("resume").onclick = () => halt(false);
$("restart").onclick = () => {
  const { byVoice, level, route } = game;
  halt(false), home(), rival ? start(byVoice) : start(byVoice, level, route);
};
$("leave").onclick = () => (halt(false), home());
addEventListener("keydown", ({ key }) => ["p", "Escape"].includes(key) && halt(!halted));
document.addEventListener("visibilitychange", () => document.hidden && halt(true));

// ---------- the first page plays with you ----------

const HELLO = { dadi: "Come, I have an idea!", mummy: "Did you eat?", chintu: "Faster, faster!", papa: "Where is my paper?", sharma: "Chai first!" };
let solvedAt = null, pointer = null;

async function wakeSound() {
  sound ??= Object.assign(new Sound(), { voices: `voice/${code}` });
  await sound.wake();
}

// The second card is the whole game in one tap: pick the right word, and the other two cards come alive.
const answer = tales.crow.accepts.idea[0];
$("try").replaceChildren(...[tales.crow.accepts.stones[0], answer].map((word) => {
  const button = make("button", word === answer ? "good" : "", ...withSound(word));
  button.onclick = async () => {
    await wakeSound();
    if (word !== answer) return button.classList.remove("no"), void button.offsetWidth, button.classList.add("no"), sound.wrong();
    solvedAt = (performance.now() - lostTime) / 1000;
    document.body.classList.add("solved");
    sound.gold(), sound.whistle(0.8);
    cheerUntil = track.now + 2.2;
  };
  return button;
}));

// Everyone on the train watches your pointer.
function gaze() {
  if (!pointer) return;
  for (const [i, who] of track.coaches.entries()) {
    const [x, y] = world.place(track.front - ENGINE - COACH * (i + 0.5), -90), far = Math.max(60, Math.hypot(pointer.x - x, pointer.y - y));
    world.people[who].gaze = [(pointer.x - x) / far, (pointer.y - y) / far];
  }
}

addEventListener("pointermove", ({ clientX, clientY }) => (pointer = { x: clientX, y: clientY }));

// Tap a passenger and they say something, tap the engine and it whistles, tap anything else and it sparks.
addEventListener("pointerdown", async ({ clientX, clientY, target }) => {
  if (target !== $("picture") || halted) return;
  await wakeSound();
  const x = world.view.x + clientX / world.view.scale, y = (clientY - world.deck) / world.view.scale, behind = track.front - ENGINE - x, who = track.coaches[Math.floor(behind / COACH)];
  if (scene === "title" && who && y > -190 && y < 0) speaks(who, HELLO[who]), sound.plank(who);
  else if (behind < 0 && x < track.front + 30 && y > -150 && y < 0) sound.whistle(0.7), world.steam(track);
  else sound.knock();
  world.sparkle({ x: x - 8, width: 16 }, ["#ffd048", "#fff3c0", "#ff9d2e"], 16, y);
});

await Promise.all(["700 25px 'Baloo 2'", "400 40px 'Yatra One'"].map((font) => document.fonts.load(font, `${text.name}a`)));
home();
requestAnimationFrame(frame);

// On our public page the server is somewhere else, and it sleeps while nobody plays. Asking now wakes it up,
// so it is ready by the time you talk. If it cannot listen today, the page is about tapping.
const server = far ? await fetch(`${far}/hello`).then((reply) => reply.json()).catch(() => ({ open: false })) : { open: true, aliens: true };
if (!server.open) {
  document.body.classList.add("taps");
  if (rival?.stops.some((s) => s.tale)) rival.stops = rival.stops.filter((s) => s.tale); // only our server can tell the new one
  if (rival) dare();
}
