// What each level asks of you, and which words Dadi picks. Every level brings one new rule.
export const LEVELS = [
  { tale: "crow", words: 3, pairs: 0, seconds: 10, letters: [0.35, 0.6, 0.85], first: "water", stop: ["कौआगंज", "KAUAGANJ"], day: [0.04, 0.2] },
  { tale: "lion", words: 4, pairs: 0, seconds: 8, letters: [0.4, 0.75], stop: ["शेरगढ़", "SHERGARH"], day: [0.2, 0.4],
    rule: ["शुद्ध हिंदी पर दुगुने अंक!\nपानी अच्छा है, जल और भी अच्छा।", "Pure Hindi scores double. “Paani” is good, “jal” is better."] },
  { tale: "tortoise", words: 5, pairs: 1, seconds: 7, letters: [0.45], stop: ["कछुआबाद", "KACHHUABAD"], day: [0.4, 0.66],
    rule: ["अब कभी दो शब्द एक साथ आएँगे!", "Now two words can come at once!"] },
  { tale: "khichdi", words: 6, pairs: 2, seconds: 6, letters: [0.6], stop: ["खिचड़ीपुर", "KHICHRIPUR"], day: [0.7, 0.98],
    rule: ["अब गाड़ी और तेज़ चलेगी!", "The train is faster now!"] },
  { tale: "dadi", words: 7, pairs: 2, seconds: 5, letters: [], last: "train", stop: ["दादीनगर", "DADINAGAR"], day: [1, 1.36],
    rule: ["अब कोई अक्षर नहीं दिखेगा!", "No more letters to help you!"] },
];
// The last level: you tell the story. Your own English cracks the track, and silence costs a passenger too.
export const YOURS = { seconds: 45, time: 6, letters: [0.5], silence: 2.4, stop: ["अपनापुर", "APNAPUR"], day: [1.36, 2.1] };
export const EXTRA = 3; // more seconds for the second word of a pair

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
      words: words.map(({ text, english }) => (asked.includes(english) ? { text: english, english, own: tale.accepts[english] } : { text })),
    };
  });
}

// How long each word waits before it is spoken, if the line takes `seconds`.
export function pace(words, seconds) {
  const weight = ({ text }) => 1.6 + text.length, total = words.reduce((sum, w) => sum + weight(w), 0);
  let before = 0;
  return words.map((w) => ((before += weight(w)) - weight(w)) / total * seconds * 0.94);
}
export const guess = (words) => 0.6 + words.reduce((sum, w) => sum + 0.16 + w.text.length * 0.045, 0); // seconds to say it, without a voice

// The pure Hindi answer, if there is one: जल for water
export const purest = (tale, english) => tale.accepts[english]?.find((own) => tale.pure.includes(own));

// Buttons for people who cannot talk aloud: the right word, its pure form and two from the same story.
export function choices(tale, english, random = Math.random) {
  const others = Object.entries(tale.accepts).filter(([e]) => e !== english).map(([, own]) => own[0]);
  const right = new Set([tale.accepts[english][0], purest(tale, english) ?? tale.accepts[english][0]]);
  return shuffled([...right, ...shuffled(others, random).slice(0, 2)], random);
}

export const points = (left, pure) => (50 + Math.round(50 * Math.max(0, left))) * (pure ? 2 : 1);
