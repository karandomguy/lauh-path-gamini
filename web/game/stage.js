// Everything in words on top of the picture: boards, the microphone, buttons and the ticket.
import { sounds, spelled, syllables } from "./sounds.js";
import { ENGLISH, code, say, text } from "./text.js";

export const $ = (id) => document.getElementById(id);
export const make = (tag, className = "", ...inside) => {
  const element = Object.assign(document.createElement(tag), { className });
  element.append(...inside);
  return element;
};
// English first, because most players are still learning to read the rest. Your own language is under it.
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
const TURNS = { listen: ["", `Listen to ${text.called.dadi}`], speak: [text.speak, `Say it in ${ENGLISH}!`], tap: [text.tap, `Tap the right ${ENGLISH} word!`] };
export const ear = {
  // "listen" while Dadi talks, "speak" or "tap" when it is your turn, or nothing
  turn(whose, hint) {
    $("ear").hidden = !whose;
    if (!whose || ($("ear").dataset.turn === whose && !hint)) return;
    $("ear").dataset.turn = whose;
    said().className = "said";
    said().replaceChildren(...(hint ?? both(...TURNS[whose])));
  },
  level(x) {
    $("ear").style.setProperty("--level", x.toFixed(2));
  },
  heard(text) {
    if (!text) return;
    said().className = "said yours";
    said().textContent = text;
  },
  wrong(text) {
    said().className = "said wrong";
    said().replaceChildren(make("s", "", text), ...both("", "Not that. Try again!"));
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
  $("banner").hidden = !own;
  $("banner").replaceChildren(...both(own, english));
}

export function showCard({ number, title, english, task, rule }) {
  $("card").replaceChildren(
    make("p", "number", ...both(`${text.level} ${number}`, `Level ${number}`)),
    make("h2", "", english),
    make("p", "local", title),
    make("p", "task", ...both(...task)),
    rule ? make("p", "rule", make("b", "", "New"), make("span", "", ...both(say(rule[0]), rule[1]))) : "",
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

export function printTicket({ won, level, stop, score, best, coaches, words, known, all }, again) {
  const mark = { true: "✓", false: "✗" };
  $("ticket").replaceChildren(
    make("header", "", make("b", "", "Lauh Path Gamini"), make("span", "", won ? "Journey done!" : `Level ${level}`)),
    make("p", "count", make("b", "", String(score)), ...both(text.points, !best ? "Points" : score >= best ? "Points. Your best so far!" : `Points. Your best is ${best}`)),
    make("p", "place", ...both(won ? say("reached", { place: stop[0] }) : text.empty, won ? "You brought the train home" : `Everyone fell off. Only ${text.called.dadi} is left`)),
    make("p", "known", make("b", "", `You know ${known} of ${all} words in ${ENGLISH}`), make("i", "", Object.assign(make("i"), { style: `width: ${(known / all) * 100}%` })), words.some((w) => !w.saved) ? "The ones you missed will come back next time." : ""),
    make("table", "",
      make("tr", "", ...[["", `${text.called.dadi} said`], [text.language, ENGLISH], [text.pure, `Pure ${ENGLISH}`], ["", ""]].map((name) => make("th", "", ...both(...name)))),
      ...words.slice(-9).map(({ english, own, pure, saved }) => make("tr", saved ? "" : "missed", make("td", "", english), make("td", "", ...(own === pure ? [] : withSound(own))), make("td", own === pure && saved ? "won" : "", ...withSound(pure)), make("td", "", mark[saved]))),
    ),
    make("div", "buttons", ...again.map(([label, english, go, plain]) => Object.assign(make("button", plain ? "plain" : "", ...both(label, english)), { onclick: go }))),
  );
  $("ticket").hidden = false;
}
