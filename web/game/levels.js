// What each level asks of you, and which words Dadi picks. Every level brings one new rule.
export const LEVELS = [
  { tale: "crow", words: 3, pairs: 0, seconds: 10, letters: [0.35, 0.6, 0.85], first: "water", day: [0.04, 0.2] },
  { tale: "lion", words: 4, pairs: 0, seconds: 8, letters: [0.4, 0.75], day: [0.2, 0.4],
    rule: "The purest words score double." },
  { tale: "tortoise", words: 5, pairs: 1, seconds: 7, letters: [0.45], day: [0.4, 0.66],
    rule: "Now two words can come at once!" },
  { tale: "khichdi", words: 6, pairs: 2, seconds: 6, letters: [0.6], day: [0.7, 0.98],
    rule: "The train is faster now!" },
  { tale: "dadi", words: 7, pairs: 2, seconds: 5, letters: [], last: "train", day: [1, 1.36],
    rule: "No more letters to help you!" },
];
export const EXTRA = 3; // more seconds for the second word of a pair
// A story that Dadi made for you. She says all its words in English. The more words you know, the less time and help you get.
export const fresh = (story, known) => ({
  story, words: Object.keys(story.accepts).length, pairs: 0, day: [0.3, 0.62],
  ...(known < 20 ? { seconds: 8, letters: [0.4, 0.75] } : known < 45 ? { seconds: 7, letters: [0.5] } : { seconds: 6, letters: [0.65] }),
});

const shuffled = (list, random) => list.map((item) => [random(), item]).sort((a, b) => a[0] - b[0]).map(([, item]) => item);

// Chooses the words that Dadi will say in English this time. Words you have
// not met yet come first, so playing again is never quite the same.
export function pick(tale, level, met = new Set(), random = Math.random) {
  const lines = tale.lines.map((words, i) => ({ i, swaps: words.flatMap((w) => (w.english ? [w.english] : [])) }));
  const chosen = new Map(); // line to English words
  const fixed = [level.first, level.last].filter(Boolean);
  for (const english of fixed) chosen.set(lines.find((l) => l.swaps.includes(english)).i, [english]);
  const free = shuffled(lines.filter((l) => l.swaps.length && !chosen.has(l.i)), random);
  const count = () => [...chosen.values()].flat().length;

  for (const { i, swaps } of free.filter((l) => l.swaps.length > 1).slice(0, level.pairs)) chosen.set(i, swaps.slice(0, 2));
  const singles = free.filter((l) => !chosen.has(l.i)).map(({ i, swaps }) => [i, shuffled(swaps, random).sort((a, b) => met.has(a) - met.has(b))[0]]);
  singles.sort(([, a], [, b]) => met.has(a) - met.has(b));
  for (const [i, english] of singles) if (count() < level.words) chosen.set(i, [english]);

  return tale.lines.map((words, i) => {
    const asked = chosen.get(i) ?? [];
    return {
      voice: [tale.id, i + 1, ...asked].join("-").replaceAll(" ", "_"),
      words: words.map(({ text, english, pause }) => (asked.includes(english) ? { text: english, english, own: tale.accepts[english], pause } : { text, pause })),
    };
  });
}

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
