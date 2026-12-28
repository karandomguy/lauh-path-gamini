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

// The four words that the aliens hold on to, all from this ride: two you missed, if there are any, and others. The same
// ride always gives the same four, so a friend gets them too.
const place = (word) => [...word].reduce((n, letter) => (n * 31 + letter.charCodeAt(0)) % 9973, 7);
export const RAID = [18, 14, 11]; // seconds, for each pace
export function fourWords(asked, saved, accepts) {
  const words = [...new Set(asked)].filter((w) => accepts[w]).sort((a, b) => place(a) - place(b)), lost = words.filter((w) => !saved.includes(w)).slice(0, 2), four = [];
  for (const word of [...lost, ...words]) {
    const taken = four.some((other) => other === word || accepts[other].some((own) => accepts[word].includes(own)));
    if (!taken && four.length < 4) four.push(word);
  }
  return four;
}

// When the aliens come: in the middle of the second or the third story, between two lines. The first time it is early in the
// second one, because everybody should meet them.
export const visit = (known, random = Math.random) => ({ level: known && random() < 0.5 ? 2 : 1, line: known ? null : 2 });
export const between = (lines, random = Math.random) => (lines < 4 ? null : 2 + Math.floor(random() * (lines - 2)));

// What a new story is made from: the last words you missed, and words you have not met. If you know them all, any will do.
export function wishes(missed, met, every, random = Math.random) {
  const others = shuffled(Object.keys(every).filter((w) => !missed.includes(w)), random), unmet = others.filter((w) => !met.has(w));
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

export const points = (left, pure) => (50 + Math.round(50 * Math.max(0, left))) * (pure ? 2 : 1);
