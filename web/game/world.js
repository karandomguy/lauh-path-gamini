// Paints one frame: the valley, the bridge of words, the train and the family.
import { INK, box, chance, clamp, line, mix, oval } from "./pen.js";
import { Person } from "./people.js";
import { DEEP, SPAN, birds, clouds, hills, makeArch, palette, sky, station, stones } from "./scenery.js";
import { coach, engine, parachute } from "./train.js";
import { COACH, ENGINE, FAMILY } from "./track.js";

const FLIGHT = 0.5; // seconds a word flies from the mouth to its place

const WOOD = {
  plain: ["#dba864", "#93602e", INK],
  cracked: ["#dd4430", "#7f160d", "#fff"],
  gold: ["#ffd048", "#b87c0a", "#4a2a00"],
  silver: ["#e3eaee", "#909da7", "#26313a"],
};
export const WORD = "700 25px 'Baloo 2'";

export class World {
  constructor(canvas) {
    this.canvas = canvas;
    this.c = canvas.getContext("2d");
    this.layer = document.createElement("canvas"); // bridge and train, so evening light can fall on them alone
    this.people = Object.fromEntries(FAMILY.map((who) => [who, new Person(who)]));
    this.view = null;
    this.sharpest = 2;
    this.frame = 16; // the usual time between two frames, in ms
    this.puffs = [];
    this.sparks = [];
    this.fallen = [];
    this.lost = []; // for the ticket
    this.shake = 0;
    this.day = 0;
    this.lastPuff = 0;
    this.voice = 0; // how loud the player is, from 0 to 1
    this.rockets = [];
    this.landing = []; // passengers on their way back
    this.floats = []; // points that rise from a mended plank
    this.resize();
    addEventListener("resize", () => this.resize());
  }

  resize() {
    if (this.w !== innerWidth) this.view = null; // turned sideways, so look afresh
    this.w = innerWidth;
    this.h = innerHeight;
    this.sharp = Math.min(this.sharpest, devicePixelRatio || 1);
    for (const canvas of [this.canvas, this.layer]) (canvas.width = this.w * this.sharp), (canvas.height = this.h * this.sharp);
    this.arch = makeArch(this.sharp);
    this.narrow = this.w < 720;
  }
  // Smooth matters more than sharp. If this computer cannot keep up, draw fewer pixels.
  keepUp(ms) {
    this.frame = mix(this.frame, ms, 0.02);
    if (this.frame < 24 || this.sharp <= 1) return;
    this.sharpest = this.sharp - 0.5;
    this.frame = 16;
    this.resize();
  }

  clear() {
    this.chat = null; // what somebody is saying just now
    for (const list of ["puffs", "sparks", "fallen", "lost", "rockets", "landing", "floats"]) this[list] = [];
    this.view = null;
  }

  // Where to stand for each scene. `share` is how much of the width the train
  // may use at a platform, because the rest belongs to a board.
  look(track, dt, scene, share = 0.61) {
    const { w, h, narrow } = this, wanted = {};
    if (scene === "fall") {
      const { x } = this.fallen.at(-1), left = Math.min(x - 210, track.front - track.length - 90), right = narrow ? left + 660 : track.front + 170;
      wanted.scale = clamp(w / (right - left), 0.5, 1.1);
      wanted.x = left - Math.max(0, (w / wanted.scale - (right - left)) / 2);
      wanted.deck = narrow ? h * 0.44 : Math.max(h * 0.44, 345); // the announcer's board needs the top
    } else if (scene === "raid") {
      // The train below and the ship above it
      wanted.scale = narrow ? w / 1010 : clamp(w / 1590, 0.5, 0.95);
      wanted.x = track.front - (w * (narrow ? 0.93 : 0.64)) / wanted.scale;
      wanted.deck = h * (narrow ? 0.62 : 0.77);
    } else if (scene === "platform") {
      wanted.scale = narrow ? 0.42 : clamp((w * share) / (track.length + 50), 0.46, 0.95);
      wanted.x = track.front - (w * (narrow ? 0.84 : share)) / wanted.scale;
      wanted.deck = h * (narrow ? 0.9 : 0.77);
    } else {
      // Dadi's coach is always in the picture, because she is the one who talks.
      const ask = scene === "ask", last = track.cracks.at(-1)?.plank;
      const left = track.front - (narrow ? 425 : ask ? 560 : Math.min(760, track.length + 60));
      const right = ask && last ? Math.max(last.x + last.width + 190, track.front + 380) : Math.max(track.head + 90, track.front + (narrow ? 330 : 640));
      wanted.scale = clamp(w / (right - left), narrow ? 0.44 : 0.56, narrow ? 0.72 : 1.12);
      wanted.x = left - Math.max(0, (w / wanted.scale - (right - left)) / 2);
      wanted.deck = h * (narrow ? 0.55 : 0.62);
    }
    const k = this.view ? 1 - Math.exp(-dt * 2.6) : 1;
    this.view ??= wanted;
    for (const part in wanted) this.view[part] = mix(this.view[part], wanted[part], k);
    this.deck = this.view.deck;
  }
  // Where a point of the world is on the screen.
  place(x, y = 0) {
    return [(x - this.view.x) * this.view.scale, this.deck + y * this.view.scale];
  }

  drop(who, x, english) {
    this.lost.push({ who, english });
    this.fallen.push({ who, x, y: -6, vx: -70, vy: -215, turn: 0, spin: -1.5, age: 0 });
    this.people[who].mood = who === "chintu" ? "cheer" : "cry"; // he has always wanted to do this
    this.shake = 1;
  }
  // A lost passenger comes back down onto the end of the train, from far above or from a place on the screen.
  land(who, x = null, y = null) {
    const back = { who, y: -760, off: 0 };
    if (x !== null) Object.assign(back, { x: this.view.x + x / this.view.scale, y: Math.min(-60, (y - this.deck) / this.view.scale) });
    this.landing.push(back);
    this.people[who].mood = "cheer";
  }
  // Sparks from a place on the screen
  burst(x, y, colours, count) {
    const { view, deck } = this;
    for (let i = 0; i < count; i++) this.sparks.push({ x: view.x + x / view.scale, y: (y - deck) / view.scale, vx: (Math.random() - 0.5) * 620, vy: -340 + Math.random() * 520, size: 3 + Math.random() * 6, life: 0.4 + Math.random() * 0.7, colour: colours[i % colours.length] });
  }
  steam(track) {
    for (let i = 0; i < 7; i++) this.puffs.push({ x: track.front - 34, y: -140 - i * 12, size: 12 + i * 2, grow: 26, age: 0, drift: i / 7 });
  }
  float(plank, text) {
    this.floats.push({ x: plank.home + plank.width / 2, y: -40, text, age: 0 });
  }
  // The mouth that a new word flies out of.
  mouth(track) {
    return [track.front - ENGINE - COACH / 2 + 14, -96];
  }
  // One firework for each person who arrived, again and again.
  celebrate(count, dt) {
    if (!count || Math.random() > dt * (0.7 + count * 0.35)) return;
    const hue = [44, 350, 28, 160, 205][Math.floor(Math.random() * 5)];
    this.rockets.push({ x: this.w * (0.06 + Math.random() * 0.6), y: this.h * (0.1 + Math.random() * 0.26), age: -0.7, hue, size: 0.7 + Math.random() * 0.6, seed: Math.random() * 99 });
  }
  sparkle(plank, colours, count = 34, y = 6) {
    for (let i = 0; i < count; i++) this.sparks.push({ x: plank.x + Math.random() * plank.width, y, vx: (Math.random() - 0.5) * 260, vy: -80 - Math.random() * 280, size: 2 + Math.random() * 5, life: 0.5 + Math.random() * 0.7, colour: colours[i % colours.length] });
  }

  move(track, dt) {
    for (const who of FAMILY) this.people[who].step(dt);
    this.shake = Math.max(0, this.shake - dt * 1.6);
    // Your voice is the fire: the louder you talk, the thicker the smoke.
    this.lastPuff += (track.speed * 0.8 + 18 + this.voice * 190) * dt;
    if (this.lastPuff > 34) {
      this.lastPuff = 0;
      this.puffs.push({ x: track.front - 34, y: -140 - track.hop(track.front - 34), size: 7 + this.voice * 11, grow: 15 + this.voice * 14, age: 0, drift: chance(track.now * 91) });
    }
    for (const p of this.puffs) (p.age += dt), (p.y -= dt * (62 - p.age * 9)), (p.x += dt * (track.speed * 0.32 - 12 + p.drift * 16)), (p.size += dt * p.grow);
    for (const r of this.rockets) r.age += dt;
    this.rockets = this.rockets.filter((r) => r.age < 1.9);
    this.puffs = this.puffs.filter((p) => p.age < 3.2);
    for (const s of this.sparks) (s.life -= dt), (s.vy += 620 * dt), (s.x += s.vx * dt), (s.y += s.vy * dt);
    this.sparks = this.sparks.filter((s) => s.life > 0);
    for (const f of this.fallen) {
      f.age += dt;
      f.open = clamp((f.age - 0.82) * 3.4);
      f.vy = f.open > 0 ? mix(f.vy, 46, dt * 9) : f.vy + 760 * dt;
      f.vx = mix(f.vx, -30 + Math.sin(f.age * 1.3) * 26, dt * 2);
      f.turn = f.open > 0 ? mix(f.turn, Math.sin(f.age * 2) * 0.16, dt * 5) : f.turn + f.spin * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
    }
    this.fallen = this.fallen.filter((f) => f.y < 1100);
    this.landing.forEach((l, i) => {
      const seat = track.front - track.length - COACH * (i + 0.5);
      if (l.x !== undefined) (l.off = l.x - seat), delete l.x;
      l.off *= Math.exp(-dt * 1.9);
      l.y = Math.min(0, l.y + Math.max(90, -l.y * 1.5) * dt);
    });
    while (this.landing[0]?.y === 0) track.coaches.push(this.landing.shift().who);
    for (const f of this.floats) (f.age += dt), (f.y -= dt * 90);
    this.floats = this.floats.filter((f) => f.age < 1.5);
  }

  draw(track, t, stations) {
    const { c, w, h, sharp, view, deck } = this, { scale } = view;
    const colours = palette(this.day), jolt = this.shake * this.shake * 9;
    const dx = (Math.random() - 0.5) * jolt, dy = (Math.random() - 0.5) * jolt;
    c.setTransform(sharp, 0, 0, sharp, 0, 0);
    sky(c, w, h, deck, this.day, colours, t);
    clouds(c, w, deck, view.x, t, colours);
    birds(c, w, deck, t, colours);
    hills(c, w, h, deck, view.x, track.travelled, scale, colours, t);

    fireworks(c, this.rockets, h);
    const smoke = colours.night > 0.4 ? "150, 160, 200" : "255, 250, 240";
    for (const p of this.puffs) {
      const [x, y] = this.place(p.x, p.y);
      oval(c, x, y, p.size * scale, p.size * scale, `rgba(${smoke}, ${0.62 * (1 - p.age / 3.2)})`);
    }

    // bridge and train, on their own layer
    const b = this.layer.getContext("2d");
    b.setTransform(1, 0, 0, 1, 0, 0);
    b.clearRect(0, 0, this.layer.width, this.layer.height);
    b.setTransform(sharp * scale, 0, 0, sharp * scale, (dx - view.x * scale) * sharp, (deck + dy) * sharp);
    b.lineJoin = b.lineCap = "round";
    this.bridge(b, track, stations, colours, view.x, view.x + w / scale);
    this.trainOn(b, track, t, colours);
    b.setTransform(1, 0, 0, 1, 0, 0);
    b.globalCompositeOperation = "source-atop";
    b.fillStyle = colours.tint;
    b.fillRect(0, 0, this.layer.width, this.layer.height);
    b.globalCompositeOperation = "source-over";
    c.drawImage(this.layer, 0, 0, w, h);

    // lamps, after the evening light so they shine
    if (colours.night > 0) {
      const glow = (x, y, size, alpha) => {
        const [sx, sy] = this.place(x, y), light = c.createRadialGradient(sx, sy, 0, sx, sy, size * scale);
        light.addColorStop(0, `rgba(255, 224, 140, ${alpha * colours.night ** 2})`);
        light.addColorStop(1, "rgba(255, 224, 140, 0)");
        c.fillStyle = light;
        c.fillRect(sx - size * scale, sy - size * scale, size * 2 * scale, size * 2 * scale);
      };
      c.globalCompositeOperation = "lighter";
      const [lx, ly] = this.place(track.front + 4, -108), far = 620 * scale, beam = c.createLinearGradient(lx, 0, lx + far, 0);
      beam.addColorStop(0, `rgba(255, 236, 170, ${0.5 * colours.night ** 2})`);
      beam.addColorStop(1, "rgba(255, 236, 170, 0)");
      c.fillStyle = beam;
      c.beginPath();
      c.moveTo(lx, ly - 5);
      c.lineTo(lx + far, ly - 80 * scale);
      c.lineTo(lx + far, ly + 190 * scale);
      c.lineTo(lx, ly + 7);
      c.fill();
      glow(track.front + 4, -108, 110, 0.8);
      glow(track.front - 184, -96, 90, 0.6);
      track.coaches.forEach((_, i) => glow(track.front - ENGINE - COACH * (i + 0.5), -80, 92, 0.34));
      c.globalCompositeOperation = "source-over";
    }

    const mist = c.createLinearGradient(0, h * 0.76, 0, h);
    mist.addColorStop(0, "rgba(255, 255, 255, 0)");
    mist.addColorStop(1, colours.low.replace("rgb", "rgba").replace(")", ", 0.72)"));
    c.fillStyle = mist;
    c.fillRect(0, h * 0.76, w, h * 0.24);
    for (const s of this.sparks) {
      const [x, y] = this.place(s.x, s.y);
      c.globalAlpha = clamp(s.life * 2);
      oval(c, x, y, s.size * scale, s.size * scale, s.colour);
    }
    c.textAlign = "center";
    c.lineJoin = "round";
    for (const f of this.floats) {
      const [x, y] = this.place(f.x, f.y);
      c.globalAlpha = clamp((1.5 - f.age) * 2.5);
      c.font = `700 ${Math.round(52 * Math.max(0.7, scale) * clamp(f.age * 7, 0.3, 1))}px 'Baloo 2'`;
      c.lineWidth = 9;
      c.strokeStyle = "#5b2a06";
      c.strokeText(f.text, x, y);
      c.fillStyle = "#ffd84f";
      c.fillText(f.text, x, y);
    }
    c.globalAlpha = 1;
  }

  bridge(c, track, stations, colours, from, to) {
    // Stone arches rise as the words reach them. Platforms stand on their own.
    for (const stretch of track.stretches.slice(-2)) {
      const end = Math.min(stretch.to, to + 18), reach = stretch.to === Infinity ? track.head : stretch.to + 200;
      if (end <= from || stretch.from >= to) continue;
      c.save();
      c.beginPath();
      c.rect(Math.max(stretch.from, from - 9), -400, end - Math.max(stretch.from, from - 9), 1200);
      c.clip();
      for (let i = Math.max(0, Math.floor((from - stretch.from) / SPAN)); stretch.from + i * SPAN < Math.min(end, reach); i++) {
        const x = stretch.from + i * SPAN, up = clamp((reach - x - 6) / 190), rise = 1 - (1 - up) ** 3;
        c.globalAlpha = clamp(up * 2);
        c.drawImage(this.arch, x, 50 + (1 - rise) * 300, SPAN, DEEP);
      }
      c.restore();
    }
    for (const { x, from: start, to: end, name, english, born } of stations) {
      if (end < from || start > to) continue;
      const left = Math.max(start, from - 60), right = Math.min(end, to + 60), rise = 1 - (1 - clamp((track.now - born) / 0.9)) ** 3;
      c.save();
      c.translate(0, (1 - rise) * 420);
      c.beginPath();
      c.rect(left, -400, right - left, 1100);
      c.clip();
      for (let i = Math.floor((left - start) / SPAN); start + i * SPAN < right; i++) {
        c.drawImage(this.arch, start + i * SPAN, 50, SPAN, DEEP);
        stones(c, start + i * SPAN, 0, SPAN, 52, 9);
      }
      station(c, x, name, english, colours.night);
      c.fillStyle = "#e0d2b4";
      c.fillRect(left, 0, right - left, 15);
      for (let i = Math.floor(left / 40); i * 40 < right; i++) (c.fillStyle = "#ffc629"), c.fillRect(i * 40, 3, 26, 6);
      c.fillStyle = "rgba(44, 24, 16, 0.6)";
      c.fillRect(left, 15, right - left, 3);
      rail(c, left, right - left);
      c.restore();
    }
    const seen = (plank) => plank.x + plank.width > from && plank.x < to, flying = [];
    for (const planks of [track.behind, track.planks]) for (const plank of planks) if (seen(plank)) track.now - plank.born < FLIGHT && plank.from ? flying.push(plank) : this.plank(c, plank, track);
    this.flying = flying; // drawn after the train, so words pass in front of it
  }

  plank(c, plank, track) {
    const age = track.now - plank.born, { width, from } = plank;
    let { state } = plank, x = plank.x + width / 2, y = 0, squash = 1, turn = 0, size = 1;
    if (from && age < FLIGHT) {
      // out of Dadi's mouth, over the engine and into place
      const k = age / FLIGHT;
      size = mix(0.35, 1, k);
      y = mix(from[1] - 27, 0, k) - 190 * Math.sin(k * Math.PI);
      x = mix(from[0], x, k);
      turn = (1 - k) * -0.5;
    } else if (!from && age < 0.4) {
      const k = age / 0.4;
      y = k < 0.6 ? -130 * (1 - k / 0.6) ** 2 : -9 * Math.sin(((k - 0.6) / 0.4) * Math.PI);
    }
    const since = track.now - (plank.turned ?? -9);
    if ((state === "gold" || state === "silver") && since < 0.5) {
      squash = Math.abs(Math.cos((since / 0.5) * Math.PI));
      if (since < 0.25) state = "cracked";
    }
    if (state === "lost") {
      if (since > 1.4) return stubs(c, plank);
      stubs(c, plank);
      y = 620 * since * since;
      turn = since * 2.2;
      state = "cracked";
    }
    const [face, edge, ink] = WOOD[state];
    c.save();
    c.translate(x, y + 27);
    c.rotate(turn);
    c.scale(size, squash * size);
    if (state === "cracked") {
      const wobble = Math.sin(track.now * 30) * 0.012;
      for (const side of [-1, 1]) {
        c.save();
        c.rotate(side * (0.07 + wobble));
        c.beginPath();
        c.moveTo(side * 3, -25);
        for (const [x, down] of [[9, -14], [1, -4], [10, 6], [3, 15], [8, 25]]) c.lineTo(side * x, down);
        c.lineTo(side * (width / 2 - 1), 25);
        c.lineTo(side * (width / 2 - 1), -25);
        c.closePath();
        c.fillStyle = face;
        c.fill();
        c.strokeStyle = edge;
        c.lineWidth = 4;
        c.stroke();
        c.restore();
      }
    } else {
      box(c, -width / 2 + 1, -25, width - 2, 50, 4, edge);
      box(c, -width / 2 + 1, -25, width - 2, 43, 4, face);
      c.fillStyle = "rgba(255, 255, 255, 0.26)";
      c.fillRect(-width / 2 + 5, -22, width - 10, 4);
      c.strokeStyle = "rgba(90, 50, 20, 0.2)";
      c.lineWidth = 1.5;
      for (const down of [-8, 8]) {
        c.beginPath();
        c.moveTo(-width / 2 + 6, down);
        c.quadraticCurveTo(0, down + 5 * Math.sin(plank.home), width / 2 - 6, down);
        c.stroke();
      }
      for (const side of [-1, 1]) oval(c, side * (width / 2 - 8), -15, 2.2, 2.2, "rgba(40, 20, 10, 0.55)");
    }
    c.fillStyle = ink;
    c.font = WORD;
    c.textAlign = "center";
    c.fillText(plank.text, 0, 6);
    c.restore();
    if (from && age < FLIGHT) return;
    if (state === "cracked") stubs(c, plank);
    else rail(c, plank.x, width);
  }

  trainOn(c, track, t, colours) {
    const night = colours.night, crackAt = track.crack?.plank.x;
    const car = (x, draw) => {
      c.save();
      c.translate(x, -9 - track.hop(x));
      c.rotate((track.hop(x - 26) - track.hop(x + 26)) / 90);
      draw();
      c.restore();
    };
    track.coaches.forEach((who, i) => car(track.front - ENGINE - COACH * (i + 0.5), () => coach(c, this.people[who], track.travelled, t, crackAt ? 1 : Math.sin(t * 0.5 + i))));
    car(track.front - 110, () => {
      c.translate(-60, 0);
      c.rotate(track.tipping * 0.13);
      c.translate(170, 0);
      engine(c, track.travelled, night);
    });
    for (const f of this.fallen) {
      c.save();
      c.translate(f.x, f.y - 40);
      c.rotate(f.turn);
      parachute(c, f.open);
      c.translate(0, 40);
      coach(c, this.people[f.who], 0, t, 0.6);
      c.restore();
    }
    for (const [i, { who, y, off }] of this.landing.entries()) {
      c.save();
      c.translate(track.front - track.length - COACH * (i + 0.5) + off, y - 49);
      c.rotate(Math.sin(t * 2.4) * 0.07 * clamp(-y / 200));
      parachute(c, clamp(-y / 60));
      c.translate(0, 40);
      coach(c, this.people[who], 0, t, 0.6);
      c.restore();
    }
    for (const plank of this.flying) this.plank(c, plank, track);
  }
}

function fireworks(c, rockets, h) {
  c.lineCap = "round";
  for (const { x, y, age, hue, size, seed } of rockets) {
    if (age < 0) {
      const at = mix(y, h * 0.75, (age / -0.7) ** 1.6);
      line(c, [x, at, x + Math.sin(seed) * 3, at + 26], 3, `hsl(${hue} 100% 80%)`);
      continue;
    }
    const open = 1 - (1 - clamp(age / 0.75)) ** 3, fade = clamp((1.9 - age) / 1.1), reach = h * 0.17 * size * open;
    oval(c, x, y, reach * 1.25, reach * 1.25, `hsl(${hue} 100% 60% / ${0.12 * fade})`);
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2 + seed, far = reach * (i % 2 ? 1 : 0.62), fall = age * age * 26;
      line(c, [x + Math.cos(a) * far * 0.74, y + Math.sin(a) * far * 0.74 + fall, x + Math.cos(a) * far, y + Math.sin(a) * far + fall], 3.2 * fade + 0.4, `hsl(${hue + (i % 2) * 18} 100% ${i % 2 ? 66 : 84}% / ${fade})`);
    }
  }
}

function rail(c, x, width) {
  c.fillStyle = "#4a3a33";
  c.fillRect(x - 0.5, -4, width + 1, 5);
  c.fillStyle = "#c7ced1";
  c.fillRect(x - 0.5, -9, width + 1, 5);
}
function stubs(c, { x, width }) {
  for (const [from, side] of [[x, 1], [x + width, -1]]) line(c, [from, -6, from + side * 9, -8, from + side * 17, -19], 5, "#aab3b7");
}
