// A challenge: your ride, in a link for a friend. The link holds all of it, so there is no account and we keep nothing:
// which stories Dadi told, which words she said in English, and what you got. A new story travels in it as well.
//
//   v13.crow.1r.1n.dw.lion.7p.7p.kq.n0.<the story>.1f.g4
//   by voice, the aliens came at stop 1 before line 3 (both count from 0, and an h after them means with hard words),
//   and for each stop: the story, the words asked, the words you got and your points

const number = (text) => (/^[0-9a-z]{1,7}$/.test(text) ? parseInt(text, 36) : NaN);
// Some of these words as one number. Each word is a bit.
const pack = (all, some) => all.reduce((sum, word, i) => sum + (some.includes(word) ? 2 ** i : 0), 0).toString(36);
const unpack = (all, bits) => all.filter((_, i) => Math.floor(number(bits) / 2 ** i) % 2);

// What you did in a ride, or nothing if a new story in it cannot be sent. What the aliens gave you counts for the stop where they came.
export function write({ byVoice, route, words, raid }, tales) {
  const stops = route.map(({ tale, story, pace }, n) => {
    const here = words.filter((w) => w.stop === n), all = Object.keys((story ?? tales[tale]).accepts), list = (some) => pack(all, some.map((w) => w.english));
    return [story ? `n${pace}` : tale, story ? story.pass : list(here), list(here.filter((w) => w.saved)), here.reduce((sum, w) => sum + w.points, n === raid?.level ? raid.points : 0).toString(36)];
  });
  return stops.every(([, what]) => what) ? [`${byVoice ? "v" : "t"}${raid ? `${raid.level}${raid.line}${raid.hard ? "h" : ""}` : ""}`, ...stops.flat()].join(".") : null;
}

// What a friend did. Anyone can change a link, so anything odd in it means that there is no challenge.
export function read(text, tales) {
  const [how, ...bits] = (text ?? "").split("."), stops = [];
  const [, voice, level, line, hard] = /^([vt])(?:([12])([2-9])(h)?)?$/.exec(how) ?? [];
  if (!voice || !bits.length || bits.length % 4 || bits.length > 12) return null;
  for (let i = 0; i < bits.length; i += 4) {
    const [name, what, saved, points] = bits.slice(i, i + 4), [, pace] = /^n([0-2])$/.exec(name) ?? [], tale = Object.hasOwn(tales, name) && name;
    const got = number(points), asked = tale && unpack(Object.keys(tales[name].accepts), what);
    if (!(got <= 99999) || !(number(saved) >= 0) || !(pace ? what : asked?.length)) return null;
    stops.push({ points: got, saved, ...(pace ? { pass: what, pace: Number(pace) } : { tale, asked }) });
  }
  return { byVoice: voice === "v", stops, visit: level ? { level: Number(level), line: Number(line), hard: Boolean(hard) } : null };
}

// The words your friend got at a stop. `accepts` are all the words of that story.
export const gotAt = ({ saved }, accepts) => unpack(Object.keys(accepts), saved);

export const total = ({ stops }, upTo = stops.length) => stops.slice(0, upTo).reduce((sum, { points }) => sum + points, 0);

// Phones have a sheet with all your chats. On a computer we copy the message, and you paste it where you like.
export async function send(words, link) {
  if (navigator.share && matchMedia("(pointer: coarse)").matches) {
    await navigator.share({ text: words, url: link }).catch(() => {}); // you may change your mind
    return "";
  }
  try {
    await navigator.clipboard.writeText(`${words}\n${link}`);
    return "Copied! Now paste it in a chat";
  } catch {
    prompt("Copy this link and send it:", link);
    return "";
  }
}
