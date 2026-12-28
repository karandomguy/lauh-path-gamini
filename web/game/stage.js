// Everything in words on top of the picture: boards, the microphone, buttons and the ticket.
import { sounds, spelled, syllables } from "./sounds.js";
import { ENGLISH, code, say, text } from "./text.js";

export const $ = (id) => document.getElementById(id);
export const make = (tag, className = "", ...inside) => {
  const element = Object.assign(document.createElement(tag), { className });
  element.append(...inside);
  return element;
};
// The few lines in the sky come in both languages, English first. Everywhere else the second language is only for
// what you are here to learn: the words and the names of the stories.
export const both = (own, english) => (own ? [english, make("small", "", own)] : [english]);
// A word with its sound under it: पानी, paani
export const withSound = (word) => (word ? [word, make("small", "sound", spelled(word, code))] : []);

// ---------- the question: idea → [उ][ ][ ] ----------

export class Question {
  constructor(english, own) {
    this.tiles = [];
    this.answer = make("span", "tiles");
    this.bar = make("i");
    this.element = make("div", "question", make("b", "", english), make("span", "arrow", "→"), this.answer, make("span", "bar", this.bar));
    this.expect(own);
    $("questions").append(this.element);
  }
  // Empty tiles, one for each syllable of the best answer
  expect(own) {
    this.own = own;
    this.tiles = [];
    this.answer.replaceChildren(
      ...(own ?? "").split(/[\s-]+/).filter(Boolean).map((word) => make("span", "", ...syllables(word, code).map((s, i) => (this.tiles.push({ s, sound: sounds(word, code)[i], tile: make("i") }), this.tiles.at(-1).tile)))),
    );
    if (!own) this.answer.textContent = "?";
  }
  // Turns the first few tiles over. Returns true if a new one was turned.
  reveal(count) {
    const fresh = this.tiles.slice(0, count).filter(({ tile }) => !tile.textContent);
    for (const { s, sound, tile } of fresh) tile.replaceChildren(s, make("small", "sound", sound)), (tile.className = "shown");
    return fresh.length > 0;
  }
  time(left) {
    this.bar.style.width = `${Math.max(0, left) * 100}%`;
    this.element.classList.toggle("hurry", left < 0.42);
  }
  close(state, own = this.own, note = "") {
    this.element.className = `question ${state}`;
    this.answer.replaceChildren(own ? make("span", "whole", ...withSound(own)) : "");
    if (note) this.element.append(make("span", "note", note));
  }
  remove() {
    this.element.remove();
  }
}

// ---------- the microphone ----------

const said = () => $("ear").querySelector(".said");
const TURNS = { listen: `Listen to ${text.called.dadi}`, speak: `Say it in ${ENGLISH}!`, tap: `Tap the right ${ENGLISH} word!` };
export const ear = {
  // "listen" while Dadi talks, "speak" or "tap" when it is your turn, or nothing
  turn(whose, hint) {
    $("ear").hidden = !whose;
    this.by();
    if (!whose || ($("ear").dataset.turn === whose && !hint)) return;
    $("ear").dataset.turn = whose;
    said().className = "said";
    said().replaceChildren(...(hint ?? [TURNS[whose]]));
  },
  level(x) {
    $("ear").style.setProperty("--level", x.toFixed(2));
  },
  heard(text) {
    if (!text) return;
    said().className = "said yours";
    said().textContent = text;
  },
  // The word that was wrong, what is wrong with it, and what to do now
  wrong(word, why, now = "") {
    said().className = "said wrong";
    said().replaceChildren(make("s", "", word), ` ${why}`, make("small", "", now));
  },
  // Who knew that, in a small label on top. Only for something that no list of ours could know.
  by(who = "", what = "") {
    $("ear").querySelector(".by").replaceChildren(...(who ? [make("b", "", who), ` ${what}`] : []));
  },
  // The word you said leaves the microphone and flies to the track.
  fly(text, [x, y]) {
    const from = said().getBoundingClientRect(), word = make("b", "flying", text);
    document.body.append(word);
    const at = (left, top, size) => ({ transform: `translate(${left}px, ${top}px) translate(-50%, -50%) scale(${size})` });
    word.animate([at(from.left + from.width / 2, from.top + from.height / 2, 1), at(x, y - 60, 1.25), at(x, y, 0.6)], { duration: 380, easing: "ease-in" }).finished.then(() => word.remove(), () => word.remove());
  },
};

// ---------- boards ----------

export function banner(own = "", english = "") {
  $("banner").hidden = !own && !english;
  $("banner").replaceChildren(...both(own, english));
}

export function showCard({ name, title, english, task, rules, thanks, thinking }) {
  $("card").classList.toggle("thinking", Boolean(thinking));
  $("card").replaceChildren(
    make("p", "number", name),
    make("h2", "", english),
    make("p", "local", title),
    make("p", "task", task),
    thanks ? make("p", "thanks", ...thanks) : "",
    rules.length ? make("div", "rule", ...rules.map(([tag, rule]) => make("p", "", make("b", "", tag), make("span", "", rule)))) : "",
  );
  $("card").hidden = false;
}
export const hideCard = () => ($("card").hidden = true);

export function announce(...lines) {
  $("announcer").replaceChildren(...lines);
  $("announcer").hidden = !lines.length;
}

export function offer(words, onPick) {
  $("choices").replaceChildren(
    ...words.map((word) => {
      const button = make("button", "", ...withSound(word));
      button.onclick = () => onPick(word) || ((button.className = "wrong"), (button.disabled = true));
      return button;
    }),
  );
  $("choices").hidden = !words.length;
}

export function trouble(text) {
  $("trouble").textContent = text;
  $("trouble").hidden = !text;
}

// ---------- the ticket ----------

export function printTicket({ won, name, score, best, words, known, all, cheer, thanks }, again, { another, challenge, rival, clip }) {
  const mark = { true: "✓", false: "✗" };
  const missed = words.filter((w) => !w.saved), worthReading = [...missed, ...words.filter((w) => w.saved).reverse()].slice(0, 5);
  const ahead = rival && score - rival.score;
  const place = !rival ? cheer || (won ? "You brought the train home." : `Everyone fell off. Only ${text.called.dadi} is left.`)
    : ahead > 0 ? `You win by ${ahead} points!` : ahead < 0 ? `Your friend is still ${-ahead} points ahead.` : "It is a tie!";
  $("ticket").replaceChildren(
    make("header", "", make("b", "", "Lauh Path Gamini"), make("span", "", won ? "Journey done!" : name)),
    rival
      ? make("p", "count duel", ...[["You", score], ["Your friend", rival.score]].map(([who, points]) => make("span", points === Math.max(score, rival.score) ? "first" : "", make("small", "", who), make("b", "", String(points)))))
      : make("p", "count", make("b", "", String(score)), make("span", "", !best ? "points" : score >= best ? "points, your best so far!" : `points. Your best is ${best}.`, make("small", cheer ? "cheer" : "", place))),
    rival ? make("p", ahead > 0 ? "place cheer" : "place", place) : "",
    clip || "",
    make("p", "known", make("b", "", `You know ${known} of ${all} words in ${ENGLISH}`), make("i", "", Object.assign(make("i"), { style: `width: ${(known / all) * 100}%` })), missed.length ? "The ones you missed will come back next time." : ""),
    rival ? duel(words, rival.got) : make("table", "",
      make("tr", "", ...[`${text.called.dadi} said`, ENGLISH, `Pure ${ENGLISH}`, ""].map((name) => make("th", "", name))),
      ...worthReading.map(({ english, own, pure, saved }) => make("tr", saved ? "" : "missed", make("td", "", english), make("td", "", ...(own === pure ? [] : withSound(own))), make("td", own === pure && saved ? "won" : "", ...withSound(pure)), make("td", "", mark[saved]))),
    ),
    make("p", "thanks", make("b", "", "With Sarvam: "), ...thanks.flatMap(([who, what], i) => [i ? " · " : "", make("b", "", who), ` ${what}`])),
    make("div", "buttons",
      another ? big("One more story", `${text.called.dadi} makes it up for you`, another) : "",
      challenge ? big(rival ? "Send it back" : "Challenge a friend", rival ? "Now it is their turn" : "Same stories, same words", async ({ currentTarget: button }) => {
        const done = await challenge();
        if (done) button.lastChild.textContent = done;
      }) : "",
      ...again.map(([label, go, plain]) => Object.assign(make("button", plain || another || challenge ? "plain" : "", label), { onclick: go })),
    ),
  );
  $("ticket").hidden = false;
}
const big = (label, small, onclick) => Object.assign(make("button", "big", label, make("small", "", small)), { onclick });

// Word by word against a friend. The words that only one of you had come first.
function duel(words, theirs) {
  const got = (w) => theirs.includes(w.english), tick = (yes) => make("td", yes ? "yes" : "no", yes ? "✓" : "✗");
  const order = (w) => (w.saved !== got(w) ? 0 : w.saved ? 2 : 1);
  return make("table", "duel",
    make("tr", "", ...[`${text.called.dadi} said`, ENGLISH, "You", "Friend"].map((name) => make("th", "", name))),
    ...[...words].sort((a, b) => order(a) - order(b)).slice(0, 5).map((w) => make("tr", "", make("td", "", w.english), make("td", "", ...withSound(w.pure || w.own)), tick(w.saved), tick(got(w)))),
  );
}

// What a new story is made of
export const whatIsIn = ({ again, fresh }) => [["You missed", again.join(", ")], ["New", fresh.join(", ")]].filter(([, words]) => words);
