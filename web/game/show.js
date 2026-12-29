// The silent film on the title board. It says what the game is about, and then it plays it in fourteen seconds, so nobody has to guess:
// Dadi says a word in English, the track breaks, you say it in your language, and then the aliens come.
import { drawShip } from "./aliens.js";
import { INK, box, clamp, line, mix, oval, shape } from "./pen.js";
import { Person } from "./people.js";
import { hills, palette, sky, stones } from "./scenery.js";
import { spelled } from "./sounds.js";
import { code, tales, text } from "./text.js";
import { coach, engine } from "./train.js";
import { COACH, ENGINE } from "./track.js";

const LONG = 14.2; // seconds
const CARD = 4.2; // before that, a card says what it is all about
const SLIPS = 1.1, CRACKS = 1.4, SPEAKS = 3, FLIES = 3.7, FIXED = 4.2; // the word
const COMES = 6.5, CRIES = 6.9, TAKES = 7.6, OPENS = 8.4, FREES = [10, 11.6], LEAVES = 13; // the aliens
const GAP = 16; // from the nose of the train to the broken plank, when it is mended

const RED = "#c9301f", GOLD = "#ffd048", PAPER = "#fffaf0";
const font = (size) => `700 ${size}px 'Baloo 2'`;
const ease = (k) => 1 - (1 - clamp(k)) ** 3;
const pop = (age) => (age < 0 ? 0 : age < 0.18 ? (age / 0.18) * 1.12 : 1);

// Every story has its own first words. "A thick forest" is in all ten languages.
const [first] = tales.lion.lines, slip = first.findIndex(({ english }) => english), forest = first[slip];
const own = (english) => tales.crow.accepts[english][0];
const RIDERS = [{ who: "mummy", english: "water", own: own("water") }, { who: "chintu", english: "idea", own: own("idea") }];

// How far the train has come after so many seconds. It slows down at the gap and hurries once the track is whole.
const speed = (s) => (s < CRACKS ? 52 : s < FIXED ? mix(52, 7, clamp((s - CRACKS) / 0.7)) : s < COMES ? mix(7, 135, clamp((s - FIXED) / 0.9)) : mix(135, 62, clamp((s - COMES) / 0.8)));
const road = [0];
for (let i = 1; i <= LONG * 60 + 1; i++) road.push(road[i - 1] + speed(i / 60) / 60);
const come = (s) => (s < 0 ? s * 52 : road[Math.min(road.length - 1, Math.round(s * 60))]);

// What the line under the film says, and from when
export const captions = (taps) => [
  [-CARD, `${taps ? "Find" : "Say"} those words in ${text.english} and get everyone home!`],
  [0, `${text.called.dadi} slips into English, and the track breaks!`],
  [SPEAKS - 0.3, taps ? `You find the ${text.english} word, and it's fixed.` : `You say it in ${text.english}, and it's fixed.`],
  [COMES - 0.1, "Aliens can show up any time and take the family."],
  [OPENS, `Say their words in ${text.english}, and everyone comes home!`],
];

export class Show {
  constructor(canvas, caption) {
    Object.assign(this, { canvas, caption, rounds: 0, before: 0, planks: null });
    this.people = Object.fromEntries(["dadi", ...RIDERS.map(({ who }) => who)].map((who) => [who, new Person(who)]));
    canvas.setAttribute("aria-label", captions(false).map(([, words]) => words).join(" "));
  }

  // From the beginning, whenever the title comes back
  rewind() {
    this.from = null;
  }

  // The words of the first line, one plank after the other. The broken one starts at 0.
  measure(c) {
    c.font = font(16);
    const wide = (words) => c.measureText(words).width + 20, planks = first.map((word, i) => ({ text: word.text, wide: i === slip ? Math.max(wide(word.text), wide("forest") + 8) : wide(word.text) }));
    let x = -planks.slice(0, slip).reduce((sum, plank) => sum + plank.wide + 2, 0);
    for (const plank of planks) (plank.x = x), (x += plank.wide + 2);
    return planks;
  }

  // `still` shows one clear moment instead of a film, for people who asked for less motion.
  draw(t, taps, still) {
    const { canvas } = this, wide = canvas.clientWidth, tall = canvas.clientHeight, sharp = Math.min(2, devicePixelRatio || 1);
    if (!wide) return;
    this.from ??= t;
    const played = t - this.from, s = still ? FLIES - 0.1 : (played % (CARD + LONG)) - CARD, dt = Math.min(0.05, t - this.before);
    this.before = t;
    this.rounds = Math.floor(played / (CARD + LONG));
    const [, words] = captions(taps).findLast(([since]) => s >= since);
    if (this.caption.textContent !== words) this.caption.textContent = words;

    if (canvas.width !== Math.round(wide * sharp) || canvas.height !== Math.round(tall * sharp)) (canvas.width = Math.round(wide * sharp)), (canvas.height = Math.round(tall * sharp));
    const c = canvas.getContext("2d"), narrow = wide < 430, scale = Math.min(wide / (narrow ? 400 : 600), tall / 250), w = wide / scale, h = tall / scale;
    c.setTransform(scale * sharp, 0, 0, scale * sharp, 0, 0);
    c.lineCap = c.lineJoin = "round";
    this.planks ??= this.measure(c);

    const deck = h - 60, small = narrow ? 0.42 : 0.5, nose = narrow ? 212 : 318, far = come(s);
    const gap = nose + GAP + come(FIXED) - far, seat = (i) => nose - (ENGINE + COACH * (i + 0.5)) * small;
    const you = { x: w - (narrow ? 42 : 54), y: 84, r: narrow ? 33 : 40 };
    const ship = this.ship(s, t, narrow, w), plank = this.planks[slip];

    // the land, and the evening that the aliens bring
    const day = mix(0.3, 0.8, ease((s - COMES + 0.5) / 1.1)), colours = palette(day);
    sky(c, w, h, deck - 14, day, colours, t);
    hills(c, w, h, deck - 14, 300 + far * 0.6, far, 0.44, colours, t);
    this.track(c, w, h, deck, gap, far, s, t);

    // the train
    for (const [i, who] of ["dadi", "mummy", "chintu"].entries()) this.coach(c, i, who, s, t, dt, seat(i), deck, small, far);
    c.save();
    c.translate(nose, deck);
    c.scale(small, small);
    engine(c, far / small, colours.night);
    c.restore();
    for (let i = 0; i < 5; i++) {
      const a = (t * 0.6 + i / 5) % 1;
      oval(c, nose - 34 * small - a * 46, deck - 142 * small - a * 24, 4 + a * 12, 4 + a * 12, `rgba(255, 250, 235, ${0.5 * (1 - a)})`);
    }
    c.globalAlpha = 0.5; // small faces must stay easy to see in the evening
    c.fillStyle = colours.tint;
    c.fillRect(0, 0, w, h);
    c.globalAlpha = 1;

    if (s > COMES) this.raid(c, s, t, ship, seat, deck, small, narrow, you);

    // Dadi's words, and later her cry
    const mouth = [seat(0) + 8, deck - 146 * small];
    if (s > 0.35 && s < SPEAKS) {
      const said = [...first.slice(0, slip).map(({ text }) => [text, INK]), ["forest…", RED, pop(s - SLIPS)]];
      this.bubble(c, mouth[0], mouth[1], said, narrow ? 20 : 23, pop(s - 0.35) * (1 - clamp((s - SPEAKS + 0.15) / 0.15)));
    }
    if (s > CRIES && s < TAKES + 0.5) this.bubble(c, mouth[0], mouth[1], [[text.shock[1], INK]], narrow ? 20 : 23, pop(s - CRIES) * (1 - clamp((s - TAKES - 0.35) / 0.15)));

    // the word flies from your mouth into the gap
    const middle = gap + plank.wide / 2;
    if (s > FLIES && s < FIXED) {
      const k = clamp((s - FLIES) / (FIXED - FLIES));
      this.board(c, mix(you.x - 90, middle, k), mix(you.y - 20, deck + 18, k * k) - Math.sin(k * Math.PI) * 14, plank.wide, forest.text, "gold", (1 - k) * -0.4, mix(1.15, 1, k));
    }
    if (s > FIXED && s < FIXED + 1.3) {
      const a = s - FIXED;
      for (let i = 0; i < 16; i++) {
        const turn = (i / 16) * Math.PI * 2, reach = 60 * ease(a / 0.7);
        if (a < 0.7) oval(c, middle + Math.cos(turn) * reach, deck + 10 + Math.sin(turn) * reach * 0.7, 4.5 * (1 - a / 0.7), 4.5 * (1 - a / 0.7), i % 2 ? GOLD : "#ff9d2e");
      }
      c.globalAlpha = clamp((1.3 - a) * 3);
      c.font = font(30);
      c.textAlign = "center";
      c.lineWidth = 6;
      c.strokeStyle = "#5b2a06";
      c.strokeText("+300", middle, deck - 30 - a * 24);
      c.fillStyle = "#ffd84f";
      c.fillText("+300", middle, deck - 30 - a * 24);
      c.globalAlpha = 1;
    }
    if (s > -0.3) this.you(c, you, s, t, narrow);
    if (s < 0) this.card(c, w, h, s, t, narrow);

    const dark = still ? 0 : Math.max(1 - clamp((s + CARD) / 0.3), clamp((s - LONG + 0.35) / 0.35));
    if (dark) (c.fillStyle = `rgba(32, 25, 19, ${dark})`), c.fillRect(0, 0, w, h);
  }

  // Dadi, large, next to one sentence about the game
  card(c, w, h, s, t, narrow) {
    const there = clamp(-s / 0.3), age = s + CARD, size = narrow ? 24 : 30, face = narrow ? 0.62 : 0.86;
    const lines = [[[`${text.called.dadi} tells a story in ${text.english},`, INK]], [["but", INK], ["English", RED], ["keeps slipping in.", INK]]];
    c.save();
    c.globalAlpha = there;
    c.fillStyle = "rgba(24, 40, 54, 0.62)";
    c.fillRect(0, 0, w, h);
    c.font = font(size);
    const space = c.measureText(" ").width, wides = lines.map((line) => line.reduce((sum, [word]) => sum + c.measureText(word).width, space * (line.length - 1)));
    const wide = Math.max(...wides) + size * 1.5, tall = size * 3.3, room = narrow ? 0 : 128, x = w / 2 + room / 2, y = narrow ? h * 0.62 : h * 0.47;
    const grown = pop(age - 0.15) * Math.min(1, (w - 24) / wide);
    c.save();
    c.translate(narrow ? w / 2 : x - wide / 2 - 78, narrow ? y - tall / 2 - 62 : y + 22);
    c.scale(face, face);
    this.host ??= new Person("dadi");
    this.host.mood = "tell";
    this.host.step(1 / 60);
    this.host.draw(c, t, 0.8);
    c.restore();
    c.translate(x, y);
    c.scale(grown, grown);
    if (!narrow) shape(c, `M${-wide / 2 + 3},-12 L${-wide / 2 - 20},6 L${-wide / 2 + 3},14Z`, PAPER, 3.6);
    else shape(c, `M-12,${-tall / 2 + 3} L4,${-tall / 2 - 16} L14,${-tall / 2 + 3}Z`, PAPER, 3.6);
    box(c, -wide / 2, -tall / 2, wide, tall, size * 0.6, PAPER, 3.6);
    c.fillStyle = PAPER;
    narrow ? c.fillRect(-10, -tall / 2 - 1, 22, 6) : c.fillRect(-wide / 2 - 1, -9, 6, 20);
    c.textAlign = "left";
    for (const [i, line] of lines.entries()) {
      let at = -wides[i] / 2;
      for (const [word, ink] of line) (c.fillStyle = ink), c.fillText(word, at, (i - 0.5) * size * 1.35 + size * 0.34), (at += c.measureText(word).width + space);
    }
    c.restore();
  }

  track(c, w, h, deck, gap, far, s, t) {
    c.save();
    c.translate(-(far % 42), 0);
    stones(c, 0, deck + 34, w + 84, h - deck - 34, 3);
    c.restore();
    c.fillStyle = "#dccdb0";
    c.fillRect(0, deck + 33, w, 5);
    const all = this.planks, last = all.at(-1), whole = s < CRACKS || s >= FIXED;
    // plain planks before the first word and after the last
    for (const [start, way] of [[gap + all[0].x - 60, -1], [gap + last.x + last.wide + 2, 1]]) for (let x = start; way < 0 ? x > -60 : x < w; x += 60 * way) if (x > -60 && x < w) this.board(c, x + 29, deck + 18, 58, "", "wood");
    for (const [i, plank] of all.entries()) {
      const x = gap + plank.x + plank.wide / 2;
      if (x < -90 || x > w + 90) continue;
      if (i !== slip) this.board(c, x, deck + 18, plank.wide, plank.text, "wood");
      else if (s < CRACKS) this.board(c, x, deck + 18, plank.wide, "", "wood");
      else if (s < FIXED) this.board(c, x, deck + 18 + (s < CRACKS + 0.3 ? Math.sin(t * 60) * 2 : 0), plank.wide, "forest", "cracked");
      else this.board(c, x, deck + 18 + Math.sin(clamp((s - FIXED) / 0.25) * Math.PI) * 5, plank.wide, plank.text, "gold");
    }
    const hole = all[slip];
    for (const [from, to] of whole ? [[0, w]] : [[0, gap + 6], [gap + hole.wide - 6, w]]) (c.fillStyle = "#4a3a33"), c.fillRect(from, deck, to - from, 3.5), (c.fillStyle = "#c7ced1"), c.fillRect(from, deck - 2, to - from, 2.5);
  }

  board(c, x, y, wide, words, kind, turn = 0, size = 1) {
    const [face, edge, ink] = { wood: ["#dba864", "#93602e", "#4a2a12"], gold: [GOLD, "#b87c0a", "#4a2a00"], cracked: ["#dd4430", "#7f160d", "#fff"] }[kind];
    c.save();
    c.translate(x, y);
    c.rotate(turn);
    c.scale(size, size);
    if (kind === "cracked") for (const side of [-1, 1]) {
      c.save();
      c.rotate(side * 0.09);
      c.beginPath();
      c.moveTo(side * 2, -14);
      for (const [a, b] of [[7, -7], [0, 0], [7, 6], [3, 14]]) c.lineTo(side * a, b);
      c.lineTo(side * (wide / 2 - 1), 14);
      c.lineTo(side * (wide / 2 - 1), -14);
      c.closePath();
      c.fillStyle = face, c.fill();
      c.strokeStyle = edge, c.lineWidth = 2.5, c.stroke();
      c.restore();
    } else box(c, -wide / 2, -14, wide, 28, 4, face, 2.5, edge);
    c.fillStyle = ink;
    c.font = font(kind === "cracked" ? 18 : 16);
    c.textAlign = "center";
    c.fillText(words, 0, 5.5, wide - 6);
    c.restore();
  }

  coach(c, i, who, s, t, dt, x, deck, small, far) {
    const person = this.people[who], rider = RIDERS.findIndex((r) => r.who === who), gone = rider >= 0 && s > TAKES && s < FREES[rider] + 0.55;
    const good = (s > FIXED && s < COMES) || s > FREES[Math.max(0, rider)] || s > FREES[1];
    person.mood = good ? "cheer" : s > COMES ? "worry" : who === "dadi" ? (s < SLIPS ? "tell" : "proud") : s > CRACKS ? "worry" : "calm";
    person.step(dt);
    c.save();
    c.translate(x, deck);
    c.scale(small, small);
    coach(c, gone ? { ...person, draw() {} } : person, far / small, t, 0.7);
    c.restore();
  }

  ship(s, t, narrow, w) {
    const at = narrow ? 104 : 246, k = ease((s - COMES) / 0.9), away = clamp((s - LEAVES) / 0.8) ** 2;
    return { x: mix(w + 120, at, k) + Math.sin(t * 1.4) * 4 - away * 40, y: mix(-10, 40, k) + Math.sin(t * 2.2) * 2.5 - away * 150, size: narrow ? 0.37 : 0.43, turn: (1 - k) * -0.3 + Math.sin(t * 1.4 + 1) * 0.05 - away * 0.4 };
  }

  raid(c, s, t, ship, seat, deck, small, narrow, you) {
    const apart = narrow ? 41 : 64, sky = 104 + clamp((deck - 200) / 60) * 34;
    for (const [i, rider] of RIDERS.entries()) {
      const up = ease((s - TAKES - i * 0.12) / 0.75), freed = s - FREES[i], home = [seat(i + 1), deck - 88 * small], high = [ship.x + (i ? apart : -apart), sky + Math.sin(t * 2 + i) * 2];
      if (s < TAKES || freed > 0.55) continue;
      const down = clamp(freed / 0.55), [x, y] = freed > 0 ? [mix(high[0], home[0], down), mix(high[1], home[1], down) - Math.sin(down * Math.PI) * 26] : [mix(home[0], high[0], up), mix(home[1], high[1], up)];
      if (freed < 0) {
        const light = c.createLinearGradient(0, ship.y, 0, y + 24);
        light.addColorStop(0, "rgba(214, 255, 236, 0.75)");
        light.addColorStop(1, "rgba(214, 255, 236, 0.12)");
        c.beginPath();
        c.moveTo(ship.x - 12, ship.y + 6), c.lineTo(ship.x + 12, ship.y + 6), c.lineTo(x + 26, y + 18), c.lineTo(x - 26, y + 18), c.closePath();
        c.fillStyle = light, c.fill();
      }
      c.save();
      c.translate(x, y);
      c.save();
      c.beginPath();
      freed < 0 ? c.arc(0, 2, mix(44, 29, up), 0, 7) : c.rect(-60, -60, 120, mix(88, 60 + 58 * small, down)); // no shoulders below the rim
      c.clip();
      c.scale(0.24 + small * 0.1, 0.24 + small * 0.1);
      this.people[rider.who].draw(c, t, 0.4);
      c.restore();
      if (freed < 0) oval(c, 0, 2, 29 * up, 29 * up, "rgba(200, 240, 255, 0.22)", 2.5, "#fff3c0");
      else if (freed < 0.3) oval(c, 0, 2, 29 + freed * 90, 29 + freed * 90, null, 5 * (1 - freed / 0.3), "#fff3c0");
      const card = pop(s - OPENS - i * 0.12);
      if (freed < 0 && card) {
        c.translate(0, 38);
        c.scale(card, card);
        c.font = font(18);
        const wide = c.measureText(rider.english).width + 20;
        box(c, -wide / 2, -13, wide, 26, 8, PAPER, 3);
        c.fillStyle = RED;
        c.textAlign = "center";
        c.fillText(rider.english, 0, 6);
      }
      c.restore();
      // your word on its way to break the beam
      const flight = clamp((freed + 0.35) / 0.35);
      if (flight > 0 && flight < 1) for (let k = 0; k < 6; k++) {
        const at = clamp(flight - k * 0.06);
        oval(c, mix(you.x - 40, x, at), mix(you.y, y, at) - Math.sin(at * Math.PI) * 18, 7 - k, 7 - k, k % 2 ? "#ff9d2e" : GOLD);
      }
    }
    drawShip(c, ship, t, s > FREES[1] || s < TAKES, 1);
    const huh = pop(s - FREES[1] - 0.25) * (1 - clamp((s - LEAVES - 0.1) / 0.15));
    if (huh) this.bubble(c, ship.x + (narrow ? 20 : 34), ship.y + 18, [[`What is ${spelled(RIDERS[1].own, code)}?!`, INK]], narrow ? 18 : 20, huh, true);
  }

  // A line of words, each in its own colour. The tail points to whoever says it, usually below.
  bubble(c, x, y, words, size, grown, below = false) {
    if (grown <= 0) return;
    c.save();
    c.translate(x, y);
    c.scale(grown, grown);
    c.font = font(size);
    const space = c.measureText(" ").width, wides = words.map(([word]) => c.measureText(word).width), wide = wides.reduce((a, b) => a + b, space * (words.length - 1)) + size * 1.2, tall = size * 1.6;
    // It may not leave the picture on the left
    const left = Math.max(8 - x, -size * 1.4);
    if (below) c.translate(0, tall + 24);
    shape(c, below ? `M2,${-tall - 8} L-4,${-tall - 26} L16,${-tall - 8}Z` : "M2,-16 L-2,3 L16,-16Z", PAPER, 3.4);
    box(c, left, -tall - 12, wide, tall, size * 0.55, PAPER, 3.4);
    c.fillStyle = PAPER, c.fillRect(3.4, below ? -tall - 13 : -17, 10, 6);
    c.textAlign = "left";
    let at = left + size * 0.6;
    for (const [i, [word, ink, shown = 1]] of words.entries()) {
      c.save();
      c.translate(at + wides[i] / 2, -12 - tall * 0.33);
      c.scale(shown, shown);
      c.fillStyle = ink;
      c.fillText(word, -wides[i] / 2, 0);
      c.restore();
      at += wides[i] + space;
    }
    c.restore();
  }

  // You are a mouth on the right. It says the word, and the sound of it is written below.
  you(c, { x, y, r }, s, t, narrow) {
    const lines = [[SPEAKS, FLIES + 0.1, forest.text], ...RIDERS.map(({ own }, i) => [FREES[i] - 1.2, FREES[i] - 0.25, own])], now = lines.find(([from, to]) => s > from && s < to);
    const talking = now && s < now[0] + 0.6, open = talking ? 0.35 + 0.65 * Math.abs(Math.sin((s - now[0]) * 11)) : 0;
    if (talking) for (let i = 0; i < 2; i++) {
      const a = (t * 1.8 + i / 2) % 1;
      c.beginPath();
      c.arc(x, y, r + 5 + a * 16, Math.PI * 0.78, Math.PI * 1.22);
      c.strokeStyle = `rgba(255, 248, 230, ${1 - a})`, c.lineWidth = 4, c.stroke();
    }
    const beat = 1 + (now ? 0.06 : 0) * Math.abs(Math.sin(t * 9));
    c.save();
    c.translate(x, y);
    c.scale(beat, beat);
    oval(c, 0, 0, r, r, "#f7dcb4", 5, now ? "#ffc629" : INK);
    if (now) oval(c, 0, 0, r + 3, r + 3, null, 2.5);
    c.scale(r / 40, r / 40);
    const low = 9 + open * 15, high = -9 - open * 5;
    // lips, then what is inside them
    shape(c, `M-27,0 C-18,${high - 5} -8,${high - 6} 0,${high} C8,${high - 6} 18,${high - 5} 27,0 C18,${low + 7} -18,${low + 7} -27,0Z`, "#d8433a", 3.5);
    if (open > 0.15) {
      c.save();
      const inside = new Path2D(`M-20,0 C-12,${high + 4} 12,${high + 4} 20,0 C12,${low} -12,${low} -20,0Z`);
      c.fillStyle = "#4f0f17", c.fill(inside);
      c.clip(inside);
      box(c, -16, high - 2, 32, 8, 3, PAPER);
      oval(c, 0, low + 2, 12, 9, "#e5676a");
      c.restore();
    } else line(c, [-20, 0, 0, 5, 20, 0], 3);
    c.restore();
    c.font = font(17);
    c.textAlign = "center";
    box(c, x - 25, y + r - 6, 50, 24, 8, "#ffc629", 3);
    c.fillStyle = INK, c.fillText("You", x, y + r + 12);
    if (!now) return;
    const grown = pop(s - now[0]) * (1 - clamp((s - now[1] + 0.1) / 0.1)), size = narrow ? 24 : s > COMES ? 25 : 30, right = x - r - (narrow ? 12 : 20), sound = spelled(now[2], code);
    if (grown <= 0) return;
    c.font = font(size * 0.58);
    const under = c.measureText(sound).width;
    c.font = font(size);
    const wide = Math.max(c.measureText(`${now[2]}!`).width, under) + size, tall = size * 2.15;
    c.save();
    const above = s > COMES; // the aliens hold somebody right beside you
    c.translate(right, above ? y - 36 : y);
    c.scale(grown, grown);
    shape(c, above ? "M-8,3 L13,22 L-8,19Z" : "M-8,-10 L11,2 L-8,10Z", GOLD, 3.4);
    box(c, -wide - 4, -tall / 2, wide, tall, size * 0.45, GOLD, 3.4);
    c.fillStyle = GOLD, c.fillRect(-9, above ? 4 : -8, 5, above ? 14 : 16);
    c.fillStyle = "#4a2a00";
    c.fillText(`${now[2]}!`, -4 - wide / 2, size * 0.02);
    c.font = font(size * 0.58);
    c.fillText(sound, -4 - wide / 2, size * 0.72);
    c.restore();
  }
}
