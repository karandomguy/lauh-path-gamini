// The language of the game. The words on screen, the stories and the voices all
// come from one file for each language, so nothing else needs to know which it is.
const asked = new URLSearchParams(location.search).get("lang");
const kept = () => {
  try {
    return localStorage.getItem("lpg-lang");
  } catch {
    return null; // private windows may refuse
  }
};
const HINDI = "hi-IN";

async function load(code) {
  const reply = await fetch(new URL(`../api/${code}.json`, import.meta.url));
  if (!reply.ok) throw new Error(`No language ${code}`);
  return reply.json();
}
const pack = await load(asked ? `${asked}-IN` : (kept() ?? HINDI)).catch(() => load(HINDI));

export const { code, languages, text, more } = pack; // more: words that only new stories have
export const tales = Object.fromEntries(pack.tales.map((tale) => [tale.id, tale]));
export const ENGLISH = text.english; // "Hindi", for the small print
export const ours = code === HINDI; // Hindi has five stories, the others three
document.documentElement.lang = code.slice(0, 2);
try {
  localStorage.setItem("lpg-lang", code);
} catch {}

// say("task", { words: 3 }) fills in the gaps of a sentence.
export const say = (key, gaps = {}) => text[key].replace(/\{(\w+)\}/g, (_, name) => gaps[name]);
