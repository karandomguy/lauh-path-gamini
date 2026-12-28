// Aliens! In the middle of a story they take everybody but Dadi. They only understand English,
// so every word you say in your own language breaks one of their beams.
import { bubble } from "./overlay.js";
import { INK, box, clamp, line, mix, oval } from "./pen.js";
import { spelled } from "./sounds.js";
import { code } from "./text.js";
import { COACH, ENGINE } from "./track.js";
import { coach } from "./train.js";

const LAND = 1.4; // seconds until the ship is there
const RISE = 1.1; // seconds to lift somebody up
const HIT = 0.36; // your word needs this long to fly up to the beam
const WAIT = 0.8, PATIENCE = 2; // when time is up, your last word is still on its way to us. If you are still talking, we wait longer
const GULP = 1.1; // seconds that you see the word you were too late for, and then the ship swallows that person
const SPOTS = { wide: [[0.25, 0.6], [0.415, 0.42], [0.585, 0.42], [0.75, 0.6]], narrow: [[0.15, 0.36], [0.385, 0.72], [0.625, 0.36], [0.85, 0.72]] };

const ease = (x) => 1 - (1 - clamp(x)) ** 3;

export class Aliens {
  points = 0;
  aim = null; // for taps: the one whose word is asked
  sleepers = []; // plain planks, because the train never stops
  chat = null;
  gone = null; // when the ship began to leave

  // `riders` are { who, id, english, own }, and the first is swallowed first. They come at this stop, before this line of
  // the story. `hard` means that some of the words are new to you.
  constructor(track, riders, { level, line, hard }) {
    Object.assign(this, { track, level, line, hard });
    this.began = track.now;
    this.opened = null;
    this.riders = riders.map((rider) => ({ ...rider, seat: null, lifted: null, freed: null, hit: false, taken: null }));
  }
  get open() {
    return this.riders.filter((r) => r.freed === null && r.taken === null);
  }
  // How much time one of them has left, from 1 to 0
  leftFor(rider) {
    return rider.left ?? (this.opened === null ? 1 : 1 - (this.track.now - this.opened) / rider.time);
  }
  // The same for the one who is next
  get left() {
    return Math.min(1, ...this.open.map((r) => this.leftFor(r)));
  }
  late({ time }) {
    const over = this.track.now - this.opened - time;
    return over > Math.min(PATIENCE, Math.max(WAIT, this.track.spoke + WAIT - this.opened - time));
  }
  // Everybody whose time was up is inside the ship by now.
  get full() {
    return this.riders.every((r) => r.taken === null || this.track.now > r.taken + GULP + 0.6);
  }
  says(words, long = 1.7) {
    this.chat = { words, since: this.track.now, long };
  }
  // The beams go on. Whoever fell off earlier is up there already.
  lift() {
    const { track } = this;
    this.riders.forEach((r, i) => Object.assign(r, { seat: track.coaches.indexOf(r.who), lifted: track.now + i * 0.14 }));
    track.coaches = track.coaches.filter((who) => !this.riders.some((r) => r.who === who));
  }
  // `times` are the seconds that each of them has.
  start(times) {
    this.riders.forEach((r, i) => (r.time = times[i]));
    this.opened = this.track.now;
  }
  free(id, own) {
    const rider = this.open.find((r) => r.id === id);
    if (rider) Object.assign(rider, { freed: this.track.now, said: own, left: this.leftFor(rider) });
    return rider;
  }
  leave() {
    this.gone = this.track.now;
  }

  // ---------- where everything is, on the screen ----------

  ship(world) {
    const { w, h, narrow } = world, { now } = this.track, size = narrow ? Math.min(0.66, w / 590) : clamp(h / 700, 0.72, 1.15);
    const came = ease((now - this.began) / LAND), away = this.gone === null ? 0 : clamp((now - this.gone) / 0.9) ** 2;
    const x = w * 0.5 + (1 - came) * w * 0.9 + Math.sin(now * 1.3) * 10 * size - away * w * 0.9, y = Math.max(h * 0.2, narrow ? 152 : 86 + 76 * size) - (1 - came) * h * 0.4 + Math.sin(now * 2.1) * 6 * size - away * h * 0.7;
    return { x, y, size, turn: Math.sin(now * 1.3 + 1) * 0.05 + (1 - came) * 0.3 - away * 0.5 };
  }
  // They are pulled closer and closer to the ship. That is the clock, and everyone has their own.
  spot(rider, world, ship = this.ship(world)) {
    const { w, deck, narrow, view } = world, [across, down] = SPOTS[narrow ? "narrow" : "wide"][this.riders.indexOf(rider)], { now } = this.track;
    const top = ship.y + 66 * ship.size, bottom = deck - 150 * view.scale - 40 * ship.size, i = this.riders.indexOf(rider);
    const pull = 0.62 * (1 - Math.max(0, this.leftFor(rider))) ** 1.5, x = w * across + Math.sin(now * 1.7 + i * 2) * 4, y = mix(top, bottom, down) + Math.sin(now * 2.3 + i) * 5;
    return [mix(x, ship.x, pull * (narrow ? 0.35 : 0.5)), mix(y, ship.y + 40 * ship.size, pull)];
  }

  // Lets the freed ones go when your word has reached them, and swallows those whose time is up.
  // `onHit` and `onGulp` make the noise.
  step(world, onHit, onGulp) {
    const { track } = this;
    while (track.head - track.front < 640) {
      this.sleepers.push({ text: "\u00a0".repeat(9 + ((this.sleepers.length * 7) % 12)) });
      track.words({ piece: this.line - 0.5, words: this.sleepers });
    }
    if (this.opened !== null) for (const r of this.open) if (this.late(r)) Object.assign(r, { taken: track.now, left: 0 }), onGulp(r);
    for (const r of this.riders) {
      const person = world.people[r.who];
      if (r.freed !== null && !r.hit && track.now > r.freed + HIT) {
        const [x, y] = this.spot(r, world);
        Object.assign(r, { hit: true, at: [x, y] });
        world.burst(x, y, ["#ffd048", "#c8ffe0", "#fff3c0", "#7ce8b0"], 46);
        world.land(r.who, x, y);
        onHit(r);
      }
      if (r.lifted !== null && !r.hit && !track.coaches.includes(r.who)) person.mood = this.leftFor(r) < 0.4 ? "cry" : "worry";
    }
  }

  // ---------- the picture ----------

  draw(c, world, t) {
    const { w } = world, { now } = this.track, ship = this.ship(world), { x, y, size } = ship, a = now - this.began;
    c.save();
    c.lineCap = c.lineJoin = "round";
    // The sky goes dark, and the train stays in the light.
    const dark = 0.5 * clamp(a / 0.8) * (this.gone === null ? 1 : 1 - clamp((now - this.gone) / 1.2)), sky = c.createLinearGradient(0, 0, 0, world.deck);
    sky.addColorStop(0, `rgba(22, 8, 46, ${dark})`);
    sky.addColorStop(0.75, "rgba(22, 8, 46, 0)");
    c.fillStyle = sky;
    c.fillRect(0, 0, w, world.deck);

    const held = this.riders.filter((r) => r.lifted !== null && now > r.lifted && !r.hit && !(r.taken !== null && now > r.taken + GULP + 0.6));
    for (const r of held) r.place = this.held(r, world, ship);
    c.globalCompositeOperation = "lighter";
    for (const r of held) this.beam(c, ship, r);
    c.globalCompositeOperation = "source-over";
    drawShip(c, ship, t, this.chat && now - this.chat.since < this.chat.long, this.left);
    for (const r of held) this.rider(c, world, r, size, t);
    for (const r of this.riders) if (r.hit) this.won(c, r, size, world);

    const { chat } = this, age = chat ? now - chat.since : 9;
    if (age < chat?.long) {
      const pop = age < 0.16 ? (age / 0.16) * 1.1 : 1 - clamp((age - chat.long + 0.2) / 0.2), text = world.narrow ? 17 : 25;
      world.narrow ? cloud(c, w / 2, y - 74 * size, chat.words, text, pop) : bubble(c, x + 74 * size, y - 24 * size, chat.words, text, `700 ${text}px 'Baloo 2'`, INK, pop);
    }
    c.restore();
  }

  // Where one of them is now, and how far on the way up (0 to 1) or into the ship (1 to 2)
  held(r, world, ship) {
    const { now, front } = this.track, spot = this.spot(r, world, ship), up = ease((now - r.lifted) / RISE);
    if (r.taken !== null && now > r.taken + GULP) {
      const into = clamp((now - r.taken - GULP) / 0.6) ** 2;
      return { x: mix(spot[0], ship.x, into), y: mix(spot[1], ship.y + 10, into), up: 1, small: 1 - into * 0.95 };
    }
    const from = r.seat < 0 ? [ship.x, ship.y + 20 * ship.size] : world.place(front - ENGINE - COACH * (r.seat + 0.5), -50);
    return { x: mix(from[0], spot[0], up), y: mix(from[1], spot[1], up), up, small: r.seat < 0 ? mix(0.2, 1, up) : 1 };
  }

  beam(c, { x, y, size }, rider) {
    const { place, id } = rider, near = this.leftFor(rider) < 0.4;
    const reach = place.y + 62 * size, wide = 62 * size * place.small, start = x + clamp((place.x - x) * 0.2, -70 * size, 70 * size), light = c.createLinearGradient(start, y, place.x, reach);
    const flicker = 0.85 + 0.15 * Math.sin(this.track.now * (near ? 34 : 13) + id);
    light.addColorStop(0, `rgba(${near ? "255, 150, 120" : "150, 255, 190"}, ${0.72 * flicker})`);
    light.addColorStop(1, `rgba(${near ? "255, 130, 110" : "120, 255, 200"}, ${0.12 * flicker})`);
    c.fillStyle = light;
    c.beginPath();
    c.moveTo(start - 11 * size, y + 20 * size);
    c.lineTo(start + 11 * size, y + 20 * size);
    c.lineTo(place.x + wide, reach);
    c.lineTo(place.x - wide, reach);
    c.fill();
  }

  rider(c, world, r, size, t) {
    const { x, y, up, small } = r.place, person = world.people[r.who], { now } = this.track, round = 64 * size;
    c.save();
    c.translate(x, y);
    if (up < 0.92 && r.seat >= 0) {
      // still in the coach
      const s = world.view.scale;
      c.rotate(Math.sin(now * 7 + r.id) * 0.12 * up);
      c.scale(s, s);
      c.translate(0, 50);
      coach(c, person, 0, t, 0);
      return c.restore();
    }
    c.scale(small, small);
    const aimed = this.aim === r;
    oval(c, 0, 0, round, round, "rgba(190, 255, 225, 0.26)");
    c.save();
    c.beginPath();
    c.arc(0, 0, round, 0, 7);
    c.clip();
    c.translate(0, 18 * size);
    c.rotate(Math.sin(now * 2 + r.id) * 0.12);
    c.scale(0.47 * size, 0.47 * size);
    person.draw(c, t, 0);
    c.restore();
    oval(c, 0, 0, round, round, null, aimed ? 6 : 3, aimed ? "#ffc629" : "rgba(225, 255, 240, 0.9)");
    const left = Math.max(0, this.leftFor(r)), near = left < 0.4;
    if (this.opened !== null && r.taken === null) {
      // how long until this one is swallowed
      c.beginPath();
      c.arc(0, 0, round + 7 * size, -Math.PI / 2, -Math.PI / 2 + left * Math.PI * 2);
      c.strokeStyle = INK, c.lineWidth = 11 * size, c.stroke();
      c.strokeStyle = near ? "#ff5a3c" : "#ffc629", c.lineWidth = 6 * size, c.stroke();
    }
    oval(c, -round * 0.42, -round * 0.5, round * 0.2, round * 0.1, "rgba(255, 255, 255, 0.6)", 0, INK, -0.7);
    if (r.taken !== null) card(c, 0, 52 * size, [r.own[0], spelled(r.own[0], code)], world.narrow, "#e9dcc4", INK);
    else if (this.opened !== null) {
      const pop = clamp((now - this.opened - this.riders.indexOf(r) * 0.12) / 0.15);
      if (near) c.rotate(Math.sin(now * 38) * 0.05);
      if (pop) c.scale(pop, pop), card(c, 0, 52 * size, [r.english], world.narrow, near ? "#c8321f" : aimed ? "#ffc629" : "#fff4d8", near ? "#fff8e6" : aimed ? INK : "#c8321f");
    }
    c.restore();
  }

  // The word that broke the beam stays in the air for a moment.
  won(c, { at: [x, y], freed, said, gained }, size, { narrow }) {
    const age = this.track.now - freed - HIT;
    if (age > 1.5) return;
    c.save();
    c.globalAlpha = 1 - clamp((age - 1.2) / 0.3);
    if (age < 0.35) oval(c, x, y, (64 + age * 160) * size, (64 + age * 160) * size, null, 7 * (1 - age / 0.35), "#fff3c0");
    c.translate(x, y - age * 26);
    const pop = age < 0.14 ? 0.6 + (age / 0.14) * 0.5 : 1;
    c.scale(pop, pop);
    card(c, 0, -24 * size, [said, `${spelled(said, code)}  +${gained}`], narrow, "#ffc629", INK);
    c.restore();
  }
}

// A word on a card. The second line is how it sounds.
function card(c, x, y, [word, sound], narrow, fill, ink) {
  const size = narrow ? 18 : 27;
  c.font = `700 ${size * 0.62}px 'Baloo 2'`;
  const under = sound ? c.measureText(sound).width : 0;
  c.font = `700 ${size}px 'Baloo 2'`;
  const wide = Math.max(c.measureText(word).width, under, size * 2) + size * 1.1, tall = sound ? size * 2.15 : size * 1.5;
  box(c, x - wide / 2, y, wide, tall, size * 0.4, fill, narrow ? 3 : 4);
  c.fillStyle = ink;
  c.textAlign = "center";
  c.fillText(word, x, y + size * 1.06);
  if (!sound) return;
  c.font = `700 ${size * 0.62}px 'Baloo 2'`;
  c.fillText(sound, x, y + size * 1.76);
}

// On a phone there is only room above the ship.
function cloud(c, x, y, words, size, pop) {
  c.save();
  c.translate(x, y);
  c.scale(pop, pop);
  c.font = `700 ${size}px 'Baloo 2'`;
  const wide = c.measureText(words).width + size * 1.4;
  c.beginPath();
  c.moveTo(-size * 0.6, -4), c.lineTo(size * 0.6, -4), c.lineTo(0, size * 0.8), c.closePath();
  c.fillStyle = "#fffaf0", c.strokeStyle = INK, c.lineWidth = 3.4;
  c.fill(), c.stroke();
  box(c, -wide / 2, -size * 1.75, wide, size * 1.75, size * 0.6, "#fffaf0", 3.4);
  c.fillRect(-size * 0.5, -6, size, 6);
  c.fillStyle = INK;
  c.textAlign = "center";
  c.fillText(words, 0, -size * 0.52);
  c.restore();
}

export function drawShip(c, { x, y, size, turn }, t, talking, left) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.scale(size, size);
  c.beginPath();
  c.ellipse(0, -14, 68, 58, 0, Math.PI, 0);
  c.closePath();
  c.fillStyle = "rgba(190, 240, 255, 0.92)", c.fill();
  c.strokeStyle = INK, c.lineWidth = 4, c.stroke();
  for (const [side, late] of [[-26, 0], [25, 1.7]]) {
    const up = talking ? -Math.abs(Math.sin(t * 9 + late)) * 6 : Math.sin(t * 2 + late) * 1.5, look = Math.sin(t * 0.9 + late) * 2.5, blink = Math.sin(t * 1.3 + late * 3) > 0.985 ? 0.15 : 1;
    line(c, [side, -48 + up, side + (side > 0 ? 6 : -6), -62 + up], 3);
    oval(c, side + (side > 0 ? 6 : -6), -64 + up, 4, 4, "#ffc629", 2);
    oval(c, side, -30 + up, 20, 23, "#7ed957", 3);
    for (const eye of [-8, 8]) oval(c, side + eye + look, -34 + up, 5.4, 8.4 * blink, INK), oval(c, side + eye + look + 1.6, -37 + up, 1.6, 2.2 * blink, "#fff");
    if (talking) oval(c, side + look, -19 + up, 5, 1.5 + Math.abs(Math.sin(t * 15 + late)) * 4, INK);
    else line(c, [side - 5 + look, -20 + up, side + look, -16 + up, side + 5 + look, -20 + up], 2.4);
  }
  oval(c, 0, 4, 152, 35, "#c8321f", 4);
  oval(c, 0, -5, 148, 25, "#e5503b");
  oval(c, -40, -12, 74, 9, "rgba(255, 255, 255, 0.16)");
  oval(c, 0, 18, 94, 13, "#8d1f14");
  for (let i = -3; i <= 3; i++) {
    const on = Math.floor(t * (left < 0.4 ? 9 : 4)) % 7 === i + 3;
    oval(c, i * 40, 9 - Math.abs(i) * 2.6, 7.5, 7.5, on ? "#fffbe0" : i % 2 ? "#ffe08a" : "#ffc629", 2.6);
  }
  c.restore();
}

// Long before that, a small ship sneaks past in the sky. Whoever looks up knows that something is coming.
export function sneak(c, { w, h, narrow }, age, t) {
  const k = age / 6;
  if (k < 0 || k > 1) return;
  const size = narrow ? 0.2 : 0.3, x = w * (1.08 - k * 1.16);
  c.save();
  c.lineCap = c.lineJoin = "round";
  drawShip(c, { x, y: h * (narrow ? 0.2 : 0.21) + Math.sin(age * 2.2) * 9, size, turn: Math.sin(age * 2.2 + 1) * 0.08 }, t, false, 1);
  c.restore();
}
