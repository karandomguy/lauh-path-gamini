// The game from the title to the ticket. Dadi tells five stories and slips in
// English words. In the last level you tell the story yourself.
import { openMic } from "../mic.js";
import { micTrouble, openLine } from "../talk.js";
import { EXTRA, LEVELS as ALL, YOURS, choices, pick, points, purest } from "./levels.js";
import { boast, danger, farewell, hud } from "./overlay.js";
import { clamp, mix } from "./pen.js";
import { drawPictures } from "./pictures.js";
import { Sound } from "./sound.js";
import { ENGLISH, code, languages, ours, say as words, tales, text } from "./text.js";
import { evenly, guess, timing } from "./timing.js";
import { $, Question, announce, banner, both, ear, hideCard, make, offer, printTicket, showCard, trouble } from "./stage.js";
import { FAMILY, PLATFORM, Track } from "./track.js";
import { WORD, World } from "./world.js";

const SPEECH = 0.012; // loudness that counts as talking
const SLOW = 0.6; // time slows down while someone floats away
const TOPICS = ["What happened today?", "Something funny from your childhood", "Who is in your family?", "Where did you last travel?", "What is your work?"];

const ruler = document.createElement("canvas").getContext("2d");
const measure = (text) => ((ruler.font = WORD), ruler.measureText(text).width);
const world = new World($("picture")), pictures = [...document.querySelectorAll("#title canvas")];
const LEVELS = ALL.filter(({ tale }) => tales[tale]);
const LAST = LEVELS.length; // the level where you tell the story, if this language has it
const TAPS = document.body.classList.contains("taps"); // our public page has no server to listen, so there you only tap

let scene = "title"; // title, card, tell, ask, fall, arrive, ready, yours, ticket
let track, stations, game = null, sound, cheerUntil = 0, loud = 0, idle = 0;
let quietAt = 0; // when the line being spoken now will be over

// What this browser remembers for each language: words you met, your best score and how far you came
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

function reset(level = 0) {
  const [name, english] = text.stations[level ? LEVELS[level - 1].tale : "start"];
  track = new Track(measure);
  stations = [{ x: -330, from: -2520, to: 0, name, english, born: -9 }];
  world.clear();
  world.day = level ? (LEVELS[level] ?? YOURS).day[0] : 0.05;
  pending = [];
  cheerUntil = idle = quietAt = 0;
  $("questions").replaceChildren();
  $("questions").hidden = false;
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
  drawLevels();
}

// ---------- one game ----------

async function start(byVoice, from = 0) {
  sound ??= Object.assign(new Sound(), { voices: `voice/${code}` });
  await sound.wake();
  trouble("");
  let mic = null;
  if (byVoice) {
    const ways = [...document.querySelectorAll("button")].filter((b) => !b.disabled);
    ways.forEach((b) => (b.disabled = true));
    $("talk").replaceChildren(...both(text.mic, "Looking for your microphone. Say something…"));
    try {
      mic = await openMic((piece, level) => {
        loud = level;
        if (listening()) game?.line?.hear(piece);
      });
    } catch (error) {
      return home(micTrouble(error));
    } finally {
      ways.forEach((b) => (b.disabled = false));
      $("talk").replaceChildren(...both(text.play, "Play"));
    }
  }
  $("title").hidden = true;
  $("ear").classList.toggle("deaf", !byVoice);
  reset(from);
  const mine = (game = { byVoice, mic, line: null, taps: !byVoice, level: from, from, told: 0, letters: [], score: 0, words: [], asked: 0, openAt: 0, said: null, over: false, praise: [] });
  for (let i = 1; i <= 5; i++) sound.load(`praise-${i}`).then((voice) => voice && mine.praise.push(voice));
  sound.load("pure").then((voice) => (mine.pure = voice));
  try {
    for (; game.level < LAST && !game.over; game.level++) {
      await tale(mine, LEVELS[game.level]);
      if (game.over) break;
      memory.set("reached", Math.max(memory.get("reached", 0), game.level + 1));
    }
    if (!game.over && byVoice && ours) await yours(mine);
    finish();
  } catch (error) {
    if (error !== LEFT) throw error;
  }
}

// The microphone is only open while a word is waiting, or when the story is yours.
const listening = () => (scene === "yours" || scene === "ready" ? true : ["tell", "ask"].includes(scene) && track.cracks.length > 0 && track.now > game.openAt);

function connect(path, onMessage) {
  const mine = game;
  return openLine({ path, onMessage: (news) => game === mine && onMessage(news), onEnd: ({ done, error }) => {
    if (game !== mine || scene === "ticket") return;
    if (done) game.summary = done;
    else home(error);
  } });
}

async function tale(mine, level) {
  const story = tales[level.tale], lines = pick(story, level, met), voices = lines.map(({ voice }) => sound.load(voice));
  Object.assign(game, { story, letters: level.letters, day: level.day, told: 0, lostHere: 0 });
  scene = "card";
  ear.turn(null);
  showCard({
    number: game.level + 1, title: story.title, english: story.english, rule: level.rule,
    task: [words("task", level), `Grandma will slip in ${level.words} English words. ${level.seconds} seconds for each.`],
  });
  sound.load(`title-${story.id}`).then((voice) => scene === "card" && say(voice));
  const opening = game.byVoice ? connect(`/ws/tale?id=${story.id}&language=${code}`, hear) : null;
  await wait(level.rule ? 5 : 3.6);
  await Promise.race([voices[0], wait(5)]);
  game.line = await opening;
  stay(mine);
  hideCard();
  sound.whistle();
  if (track.station !== null) track.depart();

  for (const [i, line] of lines.entries()) {
    const cracks = await tell(mine, line, i, voices[i], level);
    if (cracks.length) await answers(mine, cracks, level);
    if (game.over) return;
    game.told = (i + 1) / lines.length;
  }
  game.line?.stop();
  game.line = null;
  await pullIn(mine, text.stations[level.tale]);
}

// Dadi speaks a line, and each word flies to the track as she says it.
async function tell(mine, { words }, piece, loading, level) {
  scene = "tell";
  ear.turn("listen");
  const voice = await Promise.race([loading, wait(4).then(() => null)]);
  await quiet();
  stay(mine);
  const seconds = voice?.duration ?? guess(words), starts = voice ? timing(words, { data: voice.getChannelData(0), rate: voice.sampleRate }) : evenly(words);
  const began = track.now, cracks = [];
  say(voice);
  for (const [at, { english, own }] of words.entries()) {
    await wait(starts[at], began);
    track.words({ type: "final", piece, words: words.slice(0, at + 1) }, world.mouth(track));
    sound.knock();
    if (english) cracks.push(crack({ id: game.asked++, piece, at, english, own }, english === level.first));
  }
  await wait(seconds, began);
  return cracks;
}

function crack(about, guide = false) {
  const broken = track.break({ ...about, guide });
  broken.question = new Question(about.english, about.own?.[0]);
  world.shake = 0.7;
  sound.crack();
  game.said = { english: about.english, since: track.now };
  game.openAt = track.now + 0.3; // after Dadi has finished the word
  game.line?.tell({ type: "ask", id: about.id, english: about.english });
  if (guide) broken.question.reveal(99);
  yourTurn(guide && game.byVoice ? both(words("sayThis", { word: about.own[0] }), "Say it out loud!") : null);
  offerTaps();
  return broken;
}

const yourTurn = (hint) => ear.turn(game.byVoice ? "speak" : "tap", hint);

// The clock runs until every word is settled.
async function answers(mine, cracks, level) {
  const guide = cracks.find((c) => c.guide);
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
    cracks.forEach((c, i) => track.cracks.includes(c) && track.start(c, level.seconds + i * EXTRA));
    await until(() => game.over || (scene !== "fall" && !track.cracks.length));
    if (!game.over) await wait(0.9);
  }
  stay(mine);
  cracks.forEach((c) => c.question.remove());
}

function offerTaps() {
  const next = game.taps && track.cracks[0];
  if (!next?.own) return offer([]);
  offer(choices(game.story, next.english), (word) => {
    if (next.own.includes(word)) return right({ id: next.id, own: word }), true;
    sound.wrong();
    return false;
  });
}

// ---------- answers ----------

function hear(news) {
  if (!game) return;
  if (news.type === "right") return right(news);
  // While Dadi is still talking, what we hear may be her own voice from the speakers.
  if (scene !== "ask" || !track.cracks.length) return;
  if (news.type === "heard") ear.heard(news.text);
  else if (news.type === "wrong" && track.now > game.asking + 1) ear.wrong(news.text), sound.wrong();
}

function right({ id, own }) {
  const open = track.cracks.find((c) => c.id === id);
  if (!open) return;
  const best = bestFor(open.english), pure = own === best || (game.level < LAST && game.story.pure.includes(own));
  const gained = points(open.guide ? 0 : track.left(open), pure), plank = track.mend({ id, own });
  game.score += gained;
  game.words.push({ english: open.english, own, pure: pure ? own : best, saved: true });
  meet(open.english);
  // Pure Hindi scores double. If your word was an everyday one, you see the pure one for next time.
  open.question.close(pure ? "right pure" : "right", own, pure ? `${text.pure}!` : best && `${text.pure}: ${best}`);
  world.sparkle(plank, plank.state === "gold" ? ["#ffd048", "#fff3c0", "#ff9d2e"] : ["#e3eaee", "#ffffff", "#9fb4c2"]);
  if (pure) world.sparkle(plank, ["#ff8a1f", "#ffc629", "#e8407a", "#fff3c0"], 70);
  world.float(plank, `+${gained}`);
  sound.gold();
  cheerUntil = track.now + 1.6;
  if (game.byVoice) ear.fly(own, world.place(plank.home + plank.width / 2, 27));
  if (!track.cracks.length) {
    game.line?.tell({ type: "rest" });
    if (scene !== "yours") {
      ear.turn(null);
      // Dadi praises you, unless she is still in the middle of a sentence.
      if (scene === "ask" && !open.guide) praise(pure);
    }
  } else if (scene !== "yours") yourTurn(game.byVoice ? both(text.oneMore, "One more to go!") : null);
  offerTaps();
}

// The long praise is for your first pure word. After that a short one keeps the train moving.
function praise(pure) {
  say((pure && game.pure) || game.praise[Math.floor(Math.random() * game.praise.length)]);
  if (pure) game.pure = null;
}

const bestFor = (english) => (game.level < LAST && purest(game.story, english)) || "";
function meet(english) {
  met.add(english);
  memory.set("met", [...met]);
}

// ---------- losing someone ----------

async function fall({ crack: missed, who, tail, silent }) {
  const mine = game, before = scene, english = missed?.english ?? "", own = missed?.own?.[0], began = track.now;
  scene = "fall";
  game.lostHere++;
  settle(missed);
  ear.turn(null), banner();
  $("questions").hidden = true; // the announcer needs the place
  world.drop(who, tail, english);
  sound.lost();
  const gone = text.fell[who];
  if (silent) announce(`${text.silent} `, ...both(gone, "You went silent, and someone fell off!"));
  else announce(make("s", "", english), ` ${text.means} `, make("b", "", own ?? "?"), ". ", ...both(gone, "Too late, and someone fell off!"));
  await wait(0.45);
  sound.chime();
  await wait(0.35);
  for (const loading of missed?.voices ?? []) {
    const voice = await Promise.race([loading, wait(0.8).then(() => null)]);
    if (voice && game === mine) await wait(say(voice) * SLOW);
  }
  await wait(2.1, began);
  if (game !== mine) return;
  announce();
  $("questions").hidden = false;
  missed?.question.remove();
  scene = before;
  if (track.cracks.length || before === "yours") yourTurn();
  offerTaps();
}

function settle(missed) {
  offer([]);
  if (!missed) return;
  game.line?.tell({ type: "lost", id: missed.id });
  game.words.push({ english: missed.english, own: missed.own?.[0] ?? "", pure: bestFor(missed.english), saved: false });
  missed.question.close("missed");
}

function over({ crack: missed }) {
  game.over = true;
  settle(missed);
  sound.lost();
  world.shake = 1;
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
    // Nobody fell off in this level, so the last one who did may come back.
    const who = FAMILY[track.coaches.length];
    if (who) {
      banner(`${text.noneFell} ${text.back[who]}`, "Nobody fell off, so one passenger returns!");
      const back = world.land(who);
      await until(() => back.y >= 0);
      track.coaches.push(who);
      sound.gold();
    } else banner(text.noneFell, "Nobody fell off!");
    cheerUntil = track.now + 1.8;
  } else banner(words("arrived", { place: name }), `Welcome to ${english[0] + english.slice(1).toLowerCase()}`);
  await wait(1.7);
  stay(mine);
  banner();
}

// ---------- the last level: you tell the story ----------

async function yours(mine) {
  Object.assign(game, { level: LAST, letters: YOURS.letters, day: YOURS.day, told: 0, lostHere: 0, clock: 0, summary: null });
  scene = "card";
  showCard({ number: LAST + 1, title: text.yours, english: "Now you tell the story", task: [words("yoursTask", YOURS), `Keep talking for ${YOURS.seconds} seconds, without any English`] });
  sound.load("yours").then((voice) => say(voice));
  const opening = connect("/ws/ride", hearYours);
  await wait(5);
  game.line = await opening;
  stay(mine);
  hideCard();
  if (track.station !== null) track.depart();
  const topic = Math.floor(Math.random() * TOPICS.length);
  await quiet();
  stay(mine);
  scene = "ready";
  banner(text.topics[topic], TOPICS[topic]);
  ear.turn("speak", both(text.start, "Start talking!"));
  await until(() => loud > SPEECH);
  scene = "yours";
  idle = -2;
  sound.whistle();
  await until(() => game.over || (scene === "yours" && (game.clock >= YOURS.seconds || game.summary)));
  game.line.stop(); // the last words are still on their way, and then the summary
  if (game.over) return;
  await Promise.race([until(() => game.summary), wait(4)]);
  stay(mine);
  for (const open of [...track.cracks]) track.forgive(open), open.question.remove();
  const own = game.summary?.own ?? track.planks.length;
  game.score += own * 5;
  game.line = null;
  game.told = 1;
  await pullIn(mine, text.stations.yours);
}

function hearYours(news) {
  if (!game || !["ready", "yours", "fall"].includes(scene)) return;
  if (news.type === "partial" || news.type === "final") {
    for (const plank of track.words(news)) sound.plank(plank.text);
    ear.heard(news.words.slice(-5).map((w) => w.text).join(" "));
  } else if (news.type === "crack") {
    const open = track.break({ ...news, own: news.hint ? [news.hint] : null });
    if (!open) return;
    open.question = new Question(news.english, news.hint);
    track.start(open, YOURS.time);
    sound.crack();
  } else if (news.type === "chip") track.mark(news, "chipped");
  else if (news.type === "move") track.move(news);
  else if (news.type === "mend") right(news), track.cracks.length || setTimeout(() => $("questions").replaceChildren(), 900);
  else {
    const open = track.cracks.find((c) => c.id === news.id);
    if (news.type === "hint" && open) (open.own = [news.hint]), open.question.expect(news.hint);
    if (news.type === "forgive") track.forgive(news), open?.question.remove();
  }
}

function yoursStep(dt) {
  game.clock += dt;
  game.told = clamp(game.clock / YOURS.seconds);
  idle = track.head - track.front < 130 && !track.cracks.length ? idle + dt : Math.min(idle, 0);
  if (idle > 0.5) banner(text.keepOn, "Keep talking!");
  else if (game.clock > 6) banner();
  if (idle < YOURS.silence) return;
  idle = -2;
  const event = track.lose({ silent: true });
  event.type === "over" ? over(event) : fall(event);
}

// ---------- the ticket ----------

function finish() {
  const won = !game.over, { score, level, words: answered } = game, best = Math.max(score, memory.get("best", 0));
  memory.set("best", best);
  game.mic?.close();
  game.line?.stop();
  game.line = null;
  track.cracks = [];
  scene = "ticket";
  $("questions").replaceChildren();
  banner(), announce(), offer([]), ear.turn(null);
  won ? sound.home() : sound.bell(3);
  const { byVoice } = game, again = [[text.again, "Play again", () => start(byVoice)]];
  if (!won && level) again.push([words("fromLevel", { n: level + 1 }), `From level ${level + 1}`, () => start(byVoice, level), true]);
  else again.push([text.home, "Home", () => home(), true]);
  printTicket({ won, level: level + 1, stop: text.stations[byVoice && ours ? "yours" : LEVELS.at(-1).tale], score, best, coaches: track.coaches, words: answered }, again);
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
      const means = game.level < LAST ? [sound.load(`means-${open.english.replaceAll(" ", "_")}`)] : [];
      open.voices = track.coaches.length > 1 ? [...means, sound.load(`gone-${track.coaches.at(-1)}`)] : means;
    }
    const second = Math.ceil(left * open.time);
    if (left < 0.42 && second !== open.second) (open.second = second), sound.tick();
  }
}

function moods() {
  const { crack: near, coaches } = track, left = near ? track.left(near) : 1, last = coaches.at(-1);
  for (const who of coaches) {
    const person = world.people[who], dadi = who === "dadi";
    if (track.now < cheerUntil || (scene === "ticket" && !game?.over)) person.mood = "cheer";
    else if (scene === "fall" || scene === "ticket") person.mood = "cry";
    else if (dadi && game?.said && track.now - game.said.since < 2.6) person.mood = "proud";
    else if (dadi && scene === "tell") person.mood = "tell";
    else if (near) person.mood = left < 0.42 && who === last && !dadi ? "cry" : dadi && left > 0.42 ? "calm" : "worry";
    else person.mood = idle > 0.5 ? "worry" : "calm";
  }
}

let before = performance.now();
function frame(now) {
  const real = Math.min(0.05, (now - before) / 1000), t = now / 1000;
  before = now;
  world.keepUp(real * 1000);
  if (scene === "yours") yoursStep(real);
  for (const event of track.step(real * (scene === "fall" ? SLOW : 1), scene === "fall")) event.type === "over" ? over(event) : fall(event);
  if (game) clocks();
  const due = pending.filter(({ test }) => test());
  pending = pending.filter((p) => !due.includes(p));
  for (const { go } of due) go();

  if (game) world.day += (mix(...game.day, scene === "ticket" || scene === "arrive" ? 1 : game.told) - world.day) * Math.min(1, real * 1.2);
  moods();
  world.voice += (clamp(game?.byVoice && listening() ? loud * 9 : 0.3) - world.voice) * Math.min(1, real * 9);
  world.teeter += (clamp(idle) - world.teeter) * Math.min(1, real * 5);
  if (scene === "ticket" && !game?.over) world.celebrate(track.coaches.length, real);
  world.move(track, real * (scene === "fall" ? SLOW : 1));
  const platform = ["title", "ticket", "arrive"].includes(scene) || (scene === "card" && !track.planks.length);
  world.look(track, real, scene === "fall" ? "fall" : platform ? "platform" : scene === "ask" ? "ask" : "run", { title: 0.46, card: 0.5, ticket: 0.6 }[scene] ?? 0.72);

  world.draw(track, t, stations);
  if (scene === "title") drawPictures(pictures, t, TAPS);
  if (game) {
    danger(world.c, world, track, t);
    hud(world.c, world, track, { score: game.score, route: { at: game.level + (scene === "arrive" || scene === "ticket" ? (game.over ? game.told : 1) : game.told), stops: game.byVoice && ours ? LAST + 1 : LAST } }, t);
    if (game.said) boast(world.c, world, track, game.said);
    farewell(world.c, world);
    ear.level(clamp(loud * 7));
  }
  sound?.chuff(track.travelled, track.speed);
  requestAnimationFrame(frame);
}

// ---------- the title ----------

// You can start from any level you have reached. ?levels=all opens every one.
function drawLevels() {
  const reached = new URLSearchParams(location.search).get("levels") === "all" ? LAST : memory.get("reached", 0);
  $("levels").replaceChildren(
    make("span", "", ...both(text.level, "Levels")),
    ...Array.from({ length: TAPS || !ours ? LAST : LAST + 1 }, (_, i) => Object.assign(make("button", "", String(i + 1)), { disabled: i > reached, onclick: () => start(!TAPS, i), title: i > reached ? "Finish the level before it first" : "" })),
  );
}

// The words on the title board, and the row of languages to choose from
for (const place of document.querySelectorAll("[data-text]")) {
  const { text: key, en } = place.dataset;
  place.replaceChildren(...(en ? both(text[key], en.replace("Hindi", ENGLISH)) : [text[key]]));
}
document.title = text.name;
$("languages").replaceChildren(...languages.map((l) => Object.assign(make("a", l.code === code ? "chosen" : "", l.name), { href: `?lang=${l.code.slice(0, 2)}`, title: l.english, lang: l.code.slice(0, 2) })));

$("talk").onclick = () => start(true);
$("tap").onclick = () => start(false);

await Promise.all(["700 25px 'Baloo 2'", "400 40px 'Yatra One'"].map((font) => document.fonts.load(font, `${text.name}a`)));
home();
requestAnimationFrame(frame);
