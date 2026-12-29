// The bridge made of spoken words, and the train that runs behind them.
// Only positions and rules live here. world.js does the drawing.

export const FAMILY = ["dadi", "mummy", "chintu", "papa", "sharma"]; // from the engine back, so the last one goes first
export const ENGINE = 286, COACH = 126; // lengths, in world units
export const PLATFORM = 1320;
const LEAD = 480; // how far behind the last word the train likes to run
const CRUISE = 250; // its speed at that distance, in units a second
const RUNWAY = 330; // it keeps this far from a crack until the clock starts
const HANG = 0.8; // when time is up the engine hangs over the edge, because your last word is still on its way to us
const PATIENCE = 3; // and if you are still saying it, the engine waits for you, but not for longer than this
const THINK = 2.5; // after your first wrong word the train stops for so long, so that you can read what it means and try again
const GENTLE = 90; // after somebody fell off, the train starts again at this speed

class Plank {
  constructor(now) {
    this.born = now;
    this.state = "plain"; // plain, cracked, gold, silver, lost
    this.x = null; // left edge, where it is drawn
    this.home = 0; // left edge, where it belongs
    this.text = "";
    this.width = 0;
  }
  get middle() {
    return this.x + this.width / 2;
  }
}

export class Track {
  constructor(measure) {
    this.measure = measure; // text to width
    this.pieces = new Map(); // piece number to planks
    this.planks = [];
    this.behind = []; // planks from before the last platform
    this.now = 0;
    this.front = -40; // the nose of the engine
    this.speed = 0;
    this.travelled = 0;
    this.cracks = []; // open cracks, the nearest first
    this.spoke = -Infinity; // when we last heard your voice
    this.stops = -Infinity; // until when the train waits after a wrong word
    this.fell = -Infinity; // when somebody last fell off
    this.coaches = [...FAMILY];
    this.stretches = [{ from: 0, to: Infinity }]; // of bridge, between platforms
    this.station = null; // where the next platform begins, once it is in sight
  }

  get base() {
    return this.stretches.at(-1).from;
  }
  get head() {
    const last = this.planks.at(-1);
    return last ? last.home + last.width : this.base;
  }
  get crack() {
    return this.cracks[0] ?? null;
  }
  // How much of a crack's time is left, from 1 to 0. Below 0 the engine hangs over the edge.
  left({ since, time }) {
    return since === null || time === Infinity ? 1 : 1 - (this.now - since) / time;
  }
  // How long the engine hangs over the edge. A word that you began in time is never too late.
  hang({ since, time }) {
    return Math.min(PATIENCE, Math.max(HANG, this.spoke + HANG - since - time));
  }
  // From 0 to 1 while the engine goes over the edge. If it has to wait there, it rocks.
  get tipping() {
    const { crack } = this, late = crack && crack.since !== null ? (this.now - crack.since - crack.time) / HANG : 0;
    return late > 1 ? 1 + 0.15 * Math.sin((late - 1) * 7) : Math.max(0, late);
  }
  get length() {
    return ENGINE + this.coaches.length * COACH;
  }

  // ---------- words ----------

  // Lay the words of one line, as far as it is spoken. `from` is the mouth they fly out of.
  words({ piece, words }, from = null) {
    if (!this.pieces.has(piece)) this.pieces.set(piece, []);
    const planks = this.pieces.get(piece);
    words.forEach(({ text }, i) => {
      planks[i] ??= Object.assign(new Plank(this.now), { from });
      if (!["gold", "silver", "lost"].includes(planks[i].state)) this.write(planks[i], text);
    });
    this.lay();
  }

  write(plank, text) {
    if (plank.text === text) return;
    plank.text = text;
    plank.width = Math.max(54, this.measure(text) + 30);
  }

  lay() {
    this.planks = [...this.pieces.keys()].sort((a, b) => a - b).flatMap((n) => this.pieces.get(n));
    let x = this.base;
    for (const plank of this.planks) {
      plank.home = x;
      plank.x ??= x;
      x += plank.width;
    }
  }

  find(id) {
    return this.planks.find((p) => p.slip === id);
  }

  // ---------- cracks ----------

  // An English word breaks its plank. The clock starts later, with start().
  break(about) {
    const plank = Object.assign(this.pieces.get(about.piece)[about.at], { slip: about.id, state: "cracked" });
    const crack = { ...about, plank, since: null, time: Infinity, hinted: false };
    this.cracks.push(crack);
    this.cracks.sort((a, b) => a.plank.home - b.plank.home);
    return crack;
  }
  // You are speaking now.
  hears() {
    this.spoke = this.now;
  }
  start(crack, time) {
    Object.assign(crack, { since: this.now, time });
  }
  // A wrong word stops the train and its clock for a moment, but only once for each question.
  think() {
    const { crack } = this;
    if (!crack || crack.since === null || crack.thought) return;
    crack.thought = true;
    this.stops = this.now + THINK;
  }
  mend({ id, own }) {
    const plank = this.find(id), crack = this.cracks.find((c) => c.id === id);
    if (!plank || plank.state === "lost") return null;
    plank.state = crack?.hinted ? "silver" : "gold";
    plank.turned = this.now;
    this.write(plank, own);
    this.lay();
    this.cracks = this.cracks.filter((c) => c !== crack);
    this.stops = -Infinity;
    return plank;
  }

  // ---------- platforms ----------

  // The next platform comes into sight. Returns where it begins.
  arrive() {
    this.stretches.at(-1).to = this.station = this.head;
    return this.station;
  }
  get arrived() {
    return this.station !== null && this.front > this.station + this.length * 0.75 - 26;
  }
  // The train may leave, and new words are laid from the far end of the platform.
  depart() {
    this.stretches.push({ from: this.station + PLATFORM, to: Infinity });
    this.behind = [...this.behind, ...this.planks].slice(-60);
    this.planks = [];
    this.pieces = new Map();
    this.station = null;
  }

  // ---------- time ----------

  // Moves everything on by dt seconds and returns what happened.
  // While someone is falling, and while you think about a wrong word, no clock runs.
  step(dt, falling = false) {
    this.now += dt;
    const paused = falling || this.now < this.stops;
    const slide = 1 - Math.exp(-dt * 10);
    for (const plank of this.planks) plank.x += (plank.home - plank.x) * slide;
    if (paused) for (const c of this.cracks) if (c.since !== null) c.since += dt;

    const { crack } = this, happened = [];
    let wanted = Math.min(1000, (Math.max(0, this.head - this.front - 60) / LEAD) * CRUISE), limit = Infinity;
    if (!crack) wanted = Math.min(wanted, GENTLE + 45 * (this.now - this.fell));
    if (this.station !== null) {
      limit = this.station + this.length * 0.75;
      wanted = Math.min(520, (limit - this.front) * 1.1);
    }
    if (crack && (crack.since === null || crack.time === Infinity)) limit = crack.plank.home - RUNWAY;
    else if (crack) {
      const seconds = crack.time - (this.now - crack.since);
      limit = crack.plank.home - 6;
      // Fast at first, then slower and slower, to arrive exactly when the time is up.
      wanted = paused ? 0 : (2 * Math.max(0, limit - this.front)) / Math.max(seconds, 0.05);
      if (seconds <= -this.hang(crack)) {
        Object.assign(crack.plank, { state: "lost", turned: this.now });
        this.cracks.shift();
        happened.push(this.lose({ crack }));
      }
    }
    this.speed += (wanted - this.speed) * Math.min(1, dt * (crack ? 9 : 2.6));
    const moved = Math.max(0, Math.min(this.speed * dt, limit - this.front));
    this.front += moved;
    this.travelled += moved;
    if (moved === 0) this.speed *= 0.9;
    return happened;
  }

  // The last passenger falls off. Dadi stays, because someone has to finish the story.
  lose(about) {
    this.fell = this.now;
    if (this.coaches.length === 1) return { type: "over", ...about };
    return { type: "lost", ...about, who: this.coaches.pop(), tail: this.front - this.length - COACH / 2 };
  }

  // Cars hop over a plank that fell out.
  hop(x) {
    let up = 0;
    for (const planks of [this.behind, this.planks]) for (const plank of planks) if (plank.state === "lost") up += 34 * Math.exp(-(((x - plank.middle) / 58) ** 2));
    return up;
  }
}
