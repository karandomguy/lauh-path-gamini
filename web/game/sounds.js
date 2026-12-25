// How a word sounds, in English letters, so you can play without reading the script: पानी is "paani".
//
// The Indian scripts share one plan in Unicode: ক, ક and க all sit where क does, in their own
// block. So one table serves them all, and each script only adds its own habits.
const CONSONANTS = "k kh g gh ng ch chh j jh ny t th d dh n t th d dh n n p ph b bh m y r r l l zh v sh sh s h".split(" "); // from क
const VOWELS = { 5: "a", 6: "aa", 7: "i", 8: "ee", 9: "u", 10: "oo", 11: "ri", 13: "e", 14: "e", 15: "e", 16: "ai", 17: "o", 18: "o", 19: "o", 20: "au" };
const SIGNS = { 62: "aa", 63: "i", 64: "ee", 65: "u", 66: "oo", 67: "ri", 69: "e", 70: "e", 71: "e", 72: "ai", 73: "o", 74: "o", 75: "o", 76: "au" };
const DOTTED = { k: "q", j: "z", ph: "f", s: "sh" }; // with a dot below: क़ ज़ फ़ ਸ਼
const [NASAL, DOT, HALT] = [2, 60, 77];
const BLOCK = { 18: "north", 19: "bn", 20: "pa", 21: "north", 22: "or", 23: "ta", 24: "te", 25: "kn", 26: "ml" };
const SOFT_F = ["bn-IN", "gu-IN", "mr-IN", "or-IN"];
const SOUTH = ["ta", "te", "kn", "ml"];
const MORE = { "ੜ": "r", "ୟ": "y", "ୱ": "w" }; // letters outside the plan
const BARE = { // and those that never carry a vowel
  "ৎ": "t", "ൺ": "n", "ൻ": "n", "ർ": "r", "ൽ": "l", "ൾ": "l", "ൿ": "k",
};
// Words that break the rules, cut into syllables
const ODD = {
  विजयी: "vi ja yi", नियति: "ni ya ti", युवती: "yu va ti", राजमहल: "raa j ma ha l", आगबबूला: "aa g ba boo la", लौहपथगामिनी: "lau h pa th gaa mi ni", नींदिया: "nin di ya", हळूहळू: "ha loo ha lu", ਦੋਸਤ: "do s t", দুঃখিত: "duk khi to", জিতল: "ji t lo",
};

const letters = {};
const segment = (word, code) => [...(letters[code] ??= new Intl.Segmenter(code, { granularity: "grapheme" })).segment(word)].map((s) => s.segment);
export const syllables = (word, code) => segment(word.normalize("NFC"), code);

// Cuts a word into { at, c, v }: a consonant, its vowel (null is the silent or spoken "a") and where it starts.
function parts(word) {
  const found = [];
  let script = "north";
  for (let i = 0; i < word.length; i++) {
    const letter = word.charCodeAt(i), place = letter % 128, last = found.at(-1);
    script = BLOCK[letter >> 7] ?? script;
    if (BARE[word[i]]) found.push({ at: i, c: BARE[word[i]], v: "", id: 0 });
    else if (MORE[word[i]]) found.push({ at: i, c: MORE[word[i]], v: null, id: 0 });
    else if (place >= 21 && place <= 57) found.push({ at: i, c: CONSONANTS[place - 21], v: null, id: place, start: !found.length });
    else if (VOWELS[place]) found.push({ at: i, c: "", v: VOWELS[place], id: 0 });
    else if (place === HALT && last) (last.v = ""), (last.halted = true);
    else if (place === DOT && last) (last.c = DOTTED[last.c] ?? last.c), (last.dotted = true);
    else if (SIGNS[place] && last) last.v = SIGNS[place];
    else if (place === 1 || place === NASAL || (script === "pa" && place === 112)) found.push({ at: i, c: "n", v: "", nasal: place, id: 0 });
    else if (script === "pa" && place === 113) found.push({ at: i, c: "", v: "", double: true, id: 0 });
  }
  return { found, script };
}

const LIPS = /^(p|ph|b|bh|m|f)$/;

// The silent "a" of the north: नमक is na-mak, not na-ma-ka
function silence(found) {
  for (let i = found.length - 1; i > 0; i--) {
    const x = found[i], next = found[i + 1], before = found[i - 1];
    if (x.v !== null) continue;
    if (!next) x.v = before.halted && (/^[yv]$/.test(x.c) || (x.c === "r" && before.c !== "m")) ? "a" : "";
    else if (next.v !== "" && before.v !== "" && !(next.c === "y" && next.v === "ee") && !(/^[yv]$/.test(x.c) && [null, "i", "u"].includes(before.v))) x.v = "";
  }
}

const HABITS = {
  north: silence,
  pa: silence,
  // Bengali says "o" for the silent "a", and does not tell long vowels from short ones.
  bn(found) {
    found.forEach((x, i) => {
      const before = found[i - 1];
      if (x.id === 47 && !x.dotted) x.c = before?.halted && before.id !== 47 ? "y" : "j";
      if (x.dotted && /^dh?$/.test(x.c)) x.c = "r";
      if (x.id === 44 && before?.halted && [54, 56, 38, 36, 28].includes(before.id)) x.c = "";
      if (x.nasal === NASAL) x.c = "ng";
      if (x.v === null) x.v = i === found.length - 1 && i > 0 && !before.halted ? "" : "o";
      x.v = { aa: "a", ee: "i", oo: "u", a: "o", au: "ou" }[x.v] ?? x.v;
    });
  },
  or: (found) => found.forEach((x) => { if (x.id === 47) x.c = "j"; }),
  // Tamil writes k, t and p for g, d and b too. It depends on what stands next to them.
  ta(found) {
    found.forEach((x, i) => {
      const before = found[i - 1], next = found[i + 1], twice = (x.halted && next?.id === x.id) || (before?.halted && before.id === x.id);
      const soft = before && !twice && !x.halted && (before.v !== "" || /^(n|m|ng|ny)$/.test(before.was ?? before.c));
      x.was = x.c;
      if (x.id === 21) x.c = soft ? "g" : "k";
      if (x.id === 26) x.c = twice ? "ch" : before?.halted && before.id === 30 ? "j" : before?.halted ? "ch" : "s";
      if (x.id === 31) x.c = soft ? "d" : "t";
      if (x.id === 36) x.c = soft ? "dh" : "th";
      if (x.id === 42) x.c = soft ? "b" : "p";
      if (x.id === 49 && twice) x.c = x.halted ? "t" : "r";
      if (x.id === 49 && before?.halted && before.id === 41) x.c = "dr";
      if (x.halted && x.id === 25 && next) x.c = "n";
      if (x.halted && x.id === 30 && next) x.c = "n";
    });
  },
  te: southern,
  kn: southern,
  ml(found) {
    southern(found);
    found.forEach((x, i) => {
      const before = found[i - 1], next = found[i + 1], twice = (x.halted && next?.id === x.id) || (before?.halted && before.id === x.id);
      if (x.id === 31 && before && before.v !== "" && !twice) x.c = "d";
      if (x.id === 49 && (twice || before?.c === "n")) x.c = "t";
      if (x.id === 25 && twice) x.c = x.halted ? "n" : "g";
      if (x.id === 30 && twice) x.c = x.halted ? "n" : "j";
      if (x.halted && !next) x.v = "u"; // the half vowel at the end of കാട്
    });
  },
};
function southern(found) {
  for (const x of found) if (x.id === 36) x.c = "th";
}

// One sound for every syllable of the word: தண்ணீர் becomes ["tha", "n", "nee", "r"]
export function sounds(word, code) {
  const cut = syllables(word, code), whole = cut.join("");
  if (ODD[whole]) return ODD[whole].split(" ");
  const { found, script } = parts(whole);
  HABITS[script](found);
  const said = found.map((x, i) => {
    const next = found[i + 1];
    let { c } = x;
    if (c === "ph" && SOFT_F.includes(code)) c = "f";
    if (x.halted && x.id === 25 && next?.id > 20 && next.id < 25) c = "n"; // ঙ্গ is ng, not ngg
    if (x.double) c = next?.c[0] ?? "";
    else if (x.nasal && script !== "bn") c = (!next && SOUTH.includes(script)) || (next && LIPS.test(next.c)) ? "m" : "n";
    else if (x.halted && x.c === "ny") c = "n";
    else if (x.halted && next?.id === x.id && c.length === 2 && x.id) c = c[0]; // த்த is tth, not thth
    let v = x.v ?? "a";
    if (!next) v = { aa: "a", ee: "i", oo: "u" }[v] ?? v;
    if (v === "ee" && (x.c === "" || (next && !next.c && next.v) || (next?.nasal && !found[i + 2]))) v = found[i - 1]?.v || x.c ? "i" : v;
    if (v === "a" && !x.c && found[i - 1]?.v) v = ""; // ਉਪਾਅ
    if (x.nasal && !next && code === "mr-IN") c = ""; // रिकामं
    if (v === "ri" && ["te", "kn", "or"].includes(script)) v = "ru";
    return { at: x.at, text: c + v };
  });
  let from = 0;
  return cut.map((piece) => {
    const to = from + piece.length, text = said.filter(({ at }) => at >= from && at < to).map((s) => s.text).join("");
    from = to;
    return text;
  });
}

export const spelled = (phrase, code) => phrase.split(/([\s-]+)/).map((bit, i) => (i % 2 ? " " : sounds(bit, code).join(""))).join("").trim();
