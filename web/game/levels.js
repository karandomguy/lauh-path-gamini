// A ride has three stops. Dadi tells two of her old stories, and makes up the last one from the words you have just missed.
export const STOPS = [
  { words: 5, pairs: 0, seconds: 10, letters: [0.35, 0.6, 0.85], day: [0.04, 0.3] },
  { words: 7, pairs: 0, seconds: 8, letters: [0.4, 0.75], day: [0.3, 0.66],
    rule: "The purest words score double." },
  { words: 8, pairs: 1, seconds: 7, letters: [0.5], day: [0.72, 1.3],
    rule: "The train is faster now!" },
];
const ONLY = { crow: { first: "water" }, dadi: { last: "train" } }; // the word that opens or closes a story
export const EXTRA = 3; // more seconds for the second word of a pair

// ---------- how hard it is right now ----------

const LEAST = 3, HOTTEST = 7; // seconds that everybody gets, and how hot it can be
const TIMES = [3, 6, 10]; // so many right answers in a row, and your points count twice, three times and four times

// The game follows you. A quick answer makes it hotter and a miss cools it down, so a beginner and a grandmother can both
// sit on the edge of the seat. Whoever needs half the time for a word stays about where they are.
export class Nerve {
  row = 0; // right answers one after the other
  constructor(heat = 0) {
    this.heat = heat;
  }
  // `left` is how much of the time was left, from 1 to 0. Returns true if your points just started to count more.
  right(left) {
    const before = this.times;
    this.warm(left > 0.55 ? 1 : left > 0.3 ? 0.5 : left > 0.15 ? 0 : -0.5);
    this.row++;
    return this.times > before;
  }
  miss(cold = 2.5) {
    this.row = 0;
    this.warm(-cold);
  }
  warm(by) {
    this.heat = Math.max(-1, Math.min(HOTTEST, this.heat + by));
  }
  get times() {
    return 1 + TIMES.filter((n) => this.row >= n).length;
  }
  get hot() {
    return this.heat >= 3;
  }
  seconds(usual) {
    return Math.max(LEAST, usual * 0.88 ** this.heat);
  }
  // When the letters turn over, as parts of the time. The hotter it is, the less help you get.
  letters(usual) {
    return this.heat >= 4 ? [] : this.heat >= 2 ? usual.slice(-1) : usual;
  }
  // When the aliens swallow each of the four: one after the other
  raid() {
    const calm = Math.min(1, 1 - this.heat / HOTTEST);
    return [0, 1, 2, 3].map((n) => 5 + 4 * calm + n * (2.2 + 1.3 * calm));
  }
}

// Words that most of us only ever say in English
export const HARD = ["decision", "justice", "destiny", "excitement", "courage", "advice", "treasure", "promise", "challenge", "stranger", "health", "winner", "speed", "truth", "danger", "journey", "secret", "problem", "plan", "prize", "festival", "medicine", "neighbour", "mirror", "noise", "guest"];
const isHard = (word) => HARD.includes(word);

// A player who is hot gets the hardest of the stories they have heard least, and sometimes two words at once.
export function harder(route, tales, heard) {
  const [first, second, last] = route, least = Math.min(...Object.keys(tales).filter((id) => id !== first.tale).map((id) => heard[id] ?? 0));
  const [best] = Object.keys(tales).filter((id) => id !== first.tale && (heard[id] ?? 0) === least).sort((a, b) => hardness(tales[b]) - hardness(tales[a]));
  return [first, { ...stop(1, best), pairs: 1 }, last.tale === best ? { ...last, ...stop(2, second.tale), dream: last.dream } : last];
}
const hardness = (tale) => Object.keys(tale.accepts).filter(isHard).length;

// ---------- the stops ----------

// The old stories, with the ones you have heard least first. The crow opens your very first ride.
export const leastHeard = (ids, heard) => [...ids].sort((a, b) => (heard[a] ?? 0) - (heard[b] ?? 0));

export const stop = (n, tale) => ({ ...STOPS[n], ...ONLY[tale], tale });

// Where the train stops. If nobody can make up a story, the last one is an old one too.
export function ride(ids, heard, dream) {
  const [first, second, last] = leastHeard(ids, heard);
  return [stop(0, first), stop(1, second), { ...stop(2, last), dream }];
}

// A story that Dadi made for you. She says all its words in English. The more words you know, the less time and help you get.
const PACES = [{ seconds: 7, letters: [0.4, 0.7] }, { seconds: 6, letters: [0.5] }, { seconds: 5, letters: [0.65] }];
export const paceFor = (known) => (known < 20 ? 0 : known < 45 ? 1 : 2);
export const fresh = (story, pace) => ({ story, pace, words: Object.keys(story.accepts).length, pairs: 0, day: STOPS[2].day, ...PACES[pace] });

// The ride of a friend, to do again: the same stories and the same words
export const sameRide = ({ stops }) => stops.map((theirs, n) => (theirs.pass ? { day: STOPS[2].day, dream: true, theirs } : { ...stop(n, theirs.tale), asked: theirs.asked }));

const shuffled = (list, random) => list.map((item) => [random(), item]).sort((a, b) => a[0] - b[0]).map(([, item]) => item);

// Chooses the words that Dadi will say in English this time. Words you have
// not met yet come first, so playing again is never quite the same.
function choose(lines, level, met, random) {
  const chosen = new Map(); // line to English words
  const fixed = [level.first, level.last].filter(Boolean);
  for (const english of fixed) chosen.set(lines.find((l) => l.swaps.includes(english)).i, [english]);
  const free = shuffled(lines.filter((l) => l.swaps.length && !chosen.has(l.i)), random);
  const count = () => [...chosen.values()].flat().length;

  for (const { i, swaps } of free.filter((l) => l.swaps.length > 1).slice(0, level.pairs)) chosen.set(i, swaps.slice(0, 2));
  const singles = free.filter((l) => !chosen.has(l.i)).map(({ i, swaps }) => [i, shuffled(swaps, random).sort((a, b) => met.has(a) - met.has(b))[0]]);
  singles.sort(([, a], [, b]) => met.has(a) - met.has(b));
  for (const [i, english] of singles) if (count() < level.words) chosen.set(i, [english]);
  return chosen;
}

// The story as Dadi tells it now. In a challenge we know the words already.
export function pick(tale, level, met = new Set(), random = Math.random) {
  const lines = tale.lines.map((words, i) => ({ i, swaps: words.flatMap((w) => (w.english ? [w.english] : [])) }));
  const chosen = level.asked ? new Map(lines.map(({ i, swaps }) => [i, swaps.filter((w) => level.asked.includes(w))])) : choose(lines, level, met, random);

  return tale.lines.map((words, i) => {
    const asked = chosen.get(i) ?? [];
    return {
      voice: [tale.id, i + 1, ...asked].join("-").replaceAll(" ", "_"),
      words: words.map(({ text, english, pause }) => (asked.includes(english) ? { text: english, english, own: tale.accepts[english], pause } : { text, pause })),
    };
  });
}

// The four words that the aliens hold on to: two you missed in this ride, if there are any, and others from it. If you are
// hot, two of them are hard ones that you have not met in this ride. The first is the easiest, and it is swallowed first.
// The same ride always gives the same four, so a friend gets them too.
const place = (word, salt = 7) => [...word].reduce((n, letter) => (n * 31 + letter.charCodeAt(0)) % 9973, salt);
export function fourWords(asked, saved, accepts, hot = false) {
  const words = [...new Set(asked)].filter((w) => accepts[w]).sort((a, b) => place(a) - place(b)), lost = words.filter((w) => !saved.includes(w)).slice(0, 2), four = [];
  const salt = words.reduce((sum, w) => sum + place(w), 0) % 9973, strange = HARD.filter((w) => hot && accepts[w] && !asked.includes(w)).sort((a, b) => place(a, salt) - place(b, salt));
  const add = (some, most) => {
    for (const word of some) if (four.length < most && !four.some((other) => other === word || accepts[other].some((own) => accepts[word].includes(own)))) four.push(word);
  };
  add(strange, 2), add([...lost, ...words], 4);
  return four.reverse();
}

// When the aliens come: in the middle of the second or the third story, between two lines. The first time it is early in the
// second one, because everybody should meet them.
export const visit = (known, random = Math.random) => ({ level: known && random() < 0.5 ? 2 : 1, line: known ? null : 2 });
export const between = (lines, random = Math.random) => (lines < 4 ? null : 2 + Math.floor(random() * (lines - 2)));

// What a new story is made from: the last words you missed, and words you have not met. If you know them all, any will do.
// For a player who is hot the hard ones come first.
export function wishes(missed, met, every, random = Math.random, hot = false) {
  const others = shuffled(Object.keys(every).filter((w) => !missed.includes(w)), random).sort((a, b) => hot && isHard(b) - isHard(a)), unmet = others.filter((w) => !met.has(w));
  return { missed: missed.filter((w) => every[w]).slice(0, 5), new: unmet.length ? unmet : others };
}

// The purest answer, if there is one: जल for water
export const purest = (tale, english) => tale.accepts[english]?.find((own) => tale.pure.includes(own));

// Buttons for people who cannot talk aloud: the right word, its pure form and two from the same story.
export function choices(tale, english, random = Math.random) {
  const others = Object.entries(tale.accepts).filter(([e]) => e !== english).map(([, own]) => own[0]);
  const right = new Set([tale.accepts[english][0], purest(tale, english) ?? tale.accepts[english][0]]);
  return shuffled([...right, ...shuffled(others, random).slice(0, 2)], random);
}

export const points = (left, pure, times = 1) => (50 + Math.round(50 * Math.max(0, left))) * (pure ? 2 : 1) * times;
