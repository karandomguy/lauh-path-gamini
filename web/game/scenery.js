// Sky, hills, river and the stone of the viaduct. The minute runs from dawn to
// night, so every colour here depends on how far the journey has come.
import { INK, box, chance, clamp, line, mix, oval, shape } from "./pen.js";

const WHEN = [0, 0.36, 0.72, 1, 1.12]; // dawn, noon, dusk, night and the next dawn
const hour = (day) => (day > 1.12 ? day - 1.12 : day); // the second day looks like the first
const COLOURS = {
  top: ["#5a9cb4", "#2c91b0", "#46325f", "#0c1230", "#5a9cb4"],
  middle: ["#bfd6c2", "#8bcac8", "#c0547a", "#1c2959", "#bfd6c2"],
  low: ["#ffcb8e", "#e4f3d0", "#ff9a52", "#43538f", "#ffcb8e"],
  sun: ["#fff1bd", "#fffce6", "#ffd27c", "#f4f1de", "#fff1bd"],
  far: ["#a9bcae", "#86bfa8", "#8d5a77", "#28345f", "#a9bcae"],
  mid: ["#5f9886", "#3d9471", "#5a4064", "#1b2850", "#5f9886"],
  near: ["#2b6b58", "#1b6c4b", "#362c4d", "#101b39", "#2b6b58"],
  river: ["#f7d6ae", "#a9e0d0", "#ee8a5c", "#40518c", "#f7d6ae"],
};
const TINT = [[255, 190, 130, 0.14], [255, 255, 255, 0], [140, 40, 70, 0.22], [12, 18, 70, 0.46], [255, 190, 130, 0.14]];
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

function blend(list, day) {
  const i = Math.min(WHEN.length - 2, WHEN.findLastIndex((w) => day >= w)), t = clamp((day - WHEN[i]) / (WHEN[i + 1] - WHEN[i]));
  return list[i].map((v, k) => mix(v, list[i + 1][k], t));
}
const PARSED = Object.fromEntries(Object.entries(COLOURS).map(([name, list]) => [name, list.map(rgb)]));
export function palette(day) {
  day = hour(day);
  const colours = {};
  for (const name in PARSED) colours[name] = `rgb(${blend(PARSED[name], day).map(Math.round).join()})`;
  const [r, g, b, a] = blend(TINT, day);
  return { ...colours, tint: `rgba(${r | 0}, ${g | 0}, ${b | 0}, ${a})`, night: clamp((day - 0.68) / 0.24) * (1 - clamp((day - 1.01) / 0.1)) };
}

export function sky(c, w, h, horizon, day, colours, t) {
  const fill = c.createLinearGradient(0, 0, 0, horizon);
  fill.addColorStop(0, colours.top);
  fill.addColorStop(0.55, colours.middle);
  fill.addColorStop(1, colours.low);
  c.fillStyle = fill;
  c.fillRect(0, 0, w, h);
  for (let i = 0; colours.night > 0 && i < 90; i++) {
    const twinkle = 0.5 + 0.5 * Math.sin(t * 2 + i * 9);
    oval(c, chance(i) * w, chance(i + 200) * horizon * 0.8, 1.3, 1.3, `rgba(255, 253, 235, ${colours.night * twinkle})`);
  }
  // The sun crosses the sky, then the moon comes up.
  day = hour(day);
  const moon = day > 0.86, along = moon ? 0.24 : clamp(day / 0.84), size = Math.min(w, h) * (moon ? 0.055 : 0.075);
  const x = w * mix(0.12, 0.88, along), y = moon ? horizon * mix(0.7, 0.26, clamp((day - 0.86) * 9) * (1 - clamp((day - 1.02) * 10))) : horizon * (0.92 - 0.68 * Math.sin(Math.PI * mix(0.08, 0.97, along)));
  c.save();
  c.translate(x, y);
  if (!moon) {
    c.rotate(t * 0.012);
    c.fillStyle = "rgba(255, 244, 205, 0.1)";
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2, reach = Math.max(w, h);
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(Math.cos(a) * reach, Math.sin(a) * reach);
      c.lineTo(Math.cos(a + 0.17) * reach, Math.sin(a + 0.17) * reach);
      c.fill();
    }
  }
  for (const [grow, alpha] of [[2.3, 0.14], [1.5, 0.25]]) (c.globalAlpha = alpha), oval(c, 0, 0, size * grow, size * grow, colours.sun);
  c.globalAlpha = 1;
  oval(c, 0, 0, size, size, colours.sun);
  c.restore();
}

export function clouds(c, w, horizon, pan, t, colours) {
  c.fillStyle = `rgba(255, 246, 228, ${0.62 - colours.night * 0.5})`;
  const wrap = w + 500;
  for (let i = 0; i < 6; i++) {
    const size = 0.6 + chance(i + 40) * 0.8, x = ((((i * 330 + chance(i) * 160 - pan * 0.05 + t * 5) % wrap) + wrap) % wrap) - 250, y = horizon * (0.1 + chance(i + 9) * 0.42);
    c.beginPath();
    c.roundRect(x - 90 * size, y - 9 * size, 200 * size, 18 * size, 9 * size);
    c.roundRect(x - 40 * size, y - 24 * size, 110 * size, 26 * size, 13 * size);
    c.fill();
  }
}

export function birds(c, w, horizon, t, colours) {
  c.strokeStyle = colours.night > 0.5 ? "#8391bd" : "#fffaf0";
  c.lineCap = "round";
  for (let i = 0; i < 7; i++) {
    const x = ((t * 26 + i * 34) % (w + 700)) - 200, y = horizon * 0.42 + Math.abs(i - 3) * 13 + Math.sin(t + i) * 5, flap = Math.sin(t * 7 + i) * 6;
    c.lineWidth = 2.6;
    c.beginPath();
    c.moveTo(x - 11, y - flap);
    c.quadraticCurveTo(x - 4, y - 3, x, y);
    c.quadraticCurveTo(x + 4, y - 3, x + 11, y - flap);
    c.stroke();
  }
}

const roll = (x, seed, size) => size * (0.5 * Math.sin(x * 0.0023 + seed) + 0.32 * Math.sin(x * 0.0052 + seed * 2.3) + 0.18 * Math.sin(x * 0.0117 + seed * 3.7));
// The Western Ghats have flat tops, as if someone had trimmed them.
const mesa = (x) => Math.max(-0.35, Math.min(0.55, 1.5 * Math.sin(x * 0.0034) + 0.5 * Math.sin(x * 0.0091 + 1)));

// `pan` is where the picture begins, and `travelled` is how far the train has come.
export function hills(c, w, h, horizon, pan, travelled, scale, colours, t) {
  const layer = (speed, ground, colour, up) => {
    const at = (x) => x / scale + pan * speed;
    c.beginPath();
    c.moveTo(0, h);
    for (let x = 0; x <= w + 14; x += 14) c.lineTo(x, ground - up(at(x)) * scale);
    c.lineTo(w + 14, h);
    c.fillStyle = colour;
    c.fill();
    return (world) => (world - pan * speed) * scale; // where something on this layer stands on screen
  };
  const each = (speed, every, draw) => {
    const from = Math.floor((pan * speed) / every) - 1, to = Math.ceil((pan * speed + w / scale) / every) + 1;
    for (let i = from; i <= to; i++) draw(i, i * every + chance(i) * every * 0.6);
  };

  // far: table mountains with a line of rock
  layer(0.06, horizon - 6 * scale, colours.far, (x) => 62 + mesa(x) * 92);
  c.globalAlpha = 0.35;
  layer(0.06, horizon + 26 * scale, colours.mid, (x) => 40 + mesa(x + 40) * 72);
  c.globalAlpha = 1;

  // middle: terraced slopes and a temple
  const midUp = (x) => 40 + roll(x, 2, 70), midGround = horizon + 40 * scale;
  const midAt = layer(0.18, midGround, colours.mid, midUp);
  each(0.18, 1150, (i, x) => temple(c, midAt(x), midGround - (midUp(x) - 6) * scale, scale * 0.9, colours));

  // near: forest, palms and houses
  const nearUp = (x) => 34 + roll(x, 5, 54), nearGround = horizon + 128 * scale;
  const nearAt = layer(0.42, nearGround, colours.near, nearUp);
  each(0.42, 118, (i, x) => {
    const kind = chance(i + 77), y = nearGround - (nearUp(x) - 5) * scale;
    if (kind < 0.55) palm(c, nearAt(x), y, scale * mix(0.62, 1.15, chance(i + 5)), colours.near, t + i);
    else if (kind < 0.7) house(c, nearAt(x), y, scale * 0.85, colours);
    else for (let k = 0; k < 4; k++) oval(c, nearAt(x + k * 19), y - 4 * scale, 22 * scale, (16 + chance(i + k) * 14) * scale, colours.near);
  });

  // the river far below
  const river = c.createLinearGradient(0, h * 0.86, 0, h);
  river.addColorStop(0, colours.river);
  river.addColorStop(1, colours.low);
  c.fillStyle = river;
  c.beginPath();
  c.moveTo(0, h);
  for (let x = 0; x <= w + 20; x += 20) c.lineTo(x, h * 0.9 + Math.sin(x * 0.006 + travelled * 0.002) * 9);
  c.lineTo(w + 20, h);
  c.fill();
  // Things on the water drift by, and come round again. Only the train moves them and never the zoom: a long way times
  // a zoom that changes a little is a big jump.
  const drift = (i, speed) => ((((chance(i) * w * 1.4 - travelled * 0.38 + t * speed) % (w + 160)) + w + 160) % (w + 160)) - 80;
  c.fillStyle = "rgba(255, 255, 255, 0.3)";
  for (let i = 0; i < 26; i++) c.fillRect(drift(i, 12), h * mix(0.925, 0.995, chance(i + 31)), 26 + chance(i + 3) * 60, 2.2);
  if (colours.night > 0) for (let i = 0; i < 16; i++) lamp(c, drift(i + 60, 9), h * mix(0.925, 0.985, chance(i + 90)) + Math.sin(t * 1.3 + i) * 2, mix(0.7, 1.25, chance(i + 90)), colours.night, t + i);
}

// A clay lamp on a leaf, as people float them on rivers in the evening.
function lamp(c, x, y, s, night, t) {
  const flicker = 1 + Math.sin(t * 11) * 0.12, glow = c.createRadialGradient(x, y - 6 * s, 0, x, y - 6 * s, 46 * s);
  glow.addColorStop(0, `rgba(255, 190, 84, ${0.75 * night})`);
  glow.addColorStop(1, "rgba(255, 150, 60, 0)");
  c.fillStyle = glow;
  c.fillRect(x - 46 * s, y - 52 * s, 92 * s, 92 * s);
  c.globalAlpha = night;
  oval(c, x, y + 2 * s, 13 * s, 4 * s, "#a4502c");
  oval(c, x, y - 8 * s, 3.2 * s, 7.5 * s * flicker, "#fff0b8");
  c.globalAlpha = 1;
}

function palm(c, x, y, s, colour, t) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  const lean = Math.sin(t * 0.8) * 3 + 14;
  c.lineCap = "round";
  line(c, [0, 6, 2, -50, lean, -92], 6, colour);
  c.translate(lean, -92);
  for (let i = 0; i < 8; i++) {
    const a = -Math.PI * (i / 7) + Math.sin(t + i) * 0.05, dx = Math.cos(a) * 46, dy = Math.sin(a) * 26;
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(dx * 0.6, dy - 12, dx, dy + 14);
    c.quadraticCurveTo(dx * 0.5, dy + 2, 0, 0);
    c.fillStyle = colour;
    c.fill();
  }
  c.restore();
}

function house(c, x, y, s, colours) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.fillStyle = colours.near;
  c.fillRect(-24, -26, 48, 32);
  shape(c, "M-34,-24 L0,-50 L34,-24Z", colours.near);
  c.fillStyle = colours.night > 0.1 ? `rgba(255, 205, 100, ${0.25 + colours.night * 0.75})` : "rgba(255, 246, 220, 0.35)";
  c.fillRect(-13, -17, 9, 11);
  c.fillRect(6, -17, 9, 11);
  c.restore();
}

function temple(c, x, y, s, colours) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  shape(c, "M-46,8 L-46,-14 L-30,-14 L-30,-30 C-28,-70 -12,-96 -6,-112 L6,-112 C12,-96 28,-70 30,-30 L30,-14 L46,-14 L46,8Z", colours.mid);
  oval(c, 0, -117, 8, 6, colours.mid);
  line(c, [0, -118, 0, -142], 2.5, colours.mid);
  c.beginPath();
  c.moveTo(0, -141);
  c.lineTo(22, -133);
  c.lineTo(0, -126);
  c.fillStyle = "#e2632c";
  c.fill();
  c.fillStyle = `rgba(255, 205, 100, ${0.25 + colours.night * 0.7})`;
  c.fillRect(-5, -10, 10, 18);
  c.restore();
}

// ---------- stone ----------

export const SPAN = 252, DEEP = 620;

// One arch of the viaduct, drawn once and then stamped.
export function makeArch(sharpness) {
  const canvas = Object.assign(document.createElement("canvas"), { width: SPAN * sharpness, height: DEEP * sharpness }), c = canvas.getContext("2d");
  c.scale(sharpness, sharpness);
  const pier = 32, radius = (SPAN - pier * 2) / 2, spring = 54 + radius;
  stones(c, 0, 0, SPAN, DEEP, 3);
  const opening = (shift = 0) => {
    const p = new Path2D();
    p.moveTo(pier + shift, DEEP + 9);
    p.lineTo(pier + shift, spring);
    p.arc(SPAN / 2 + shift, spring, radius, Math.PI, 0);
    p.lineTo(SPAN - pier + shift, DEEP + 9);
    p.closePath();
    return p;
  };
  c.globalCompositeOperation = "destination-out";
  c.fillStyle = "#000";
  c.fill(opening());
  c.globalCompositeOperation = "source-over";
  // the inside of the arch, seen a little from the right
  c.save();
  c.clip(opening());
  const inside = new Path2D(opening());
  inside.addPath(opening(20));
  c.fillStyle = "#857460";
  c.fill(inside, "evenodd");
  c.restore();
  // the ring of wedge stones
  c.lineWidth = 20;
  c.strokeStyle = "#d8c8aa";
  c.beginPath();
  c.arc(SPAN / 2, spring, radius + 10, Math.PI, 0);
  c.stroke();
  for (let i = 0; i <= 15; i++) {
    const a = Math.PI + (i / 15) * Math.PI;
    line(c, [SPAN / 2 + Math.cos(a) * radius, spring + Math.sin(a) * radius, SPAN / 2 + Math.cos(a) * (radius + 20), spring + Math.sin(a) * (radius + 20)], 1.6, "rgba(60, 38, 24, 0.6)");
  }
  c.lineWidth = 2.6;
  c.strokeStyle = "rgba(44, 24, 16, 0.75)";
  c.stroke(opening());
  for (const x of [0, SPAN - pier - 5]) box(c, x, spring - 2, pier + 5, 11, 2, "#dccdb0", 2, "rgba(44, 24, 16, 0.6)");
  for (let i = 0; i < 9; i++) oval(c, chance(i + 3) * SPAN, 12 + chance(i + 8) * 40, 12 + chance(i) * 14, 4, "rgba(70, 110, 60, 0.22)");
  box(c, -4, 0, SPAN + 8, 13, 0, "#dccdb0", 2, "rgba(44, 24, 16, 0.6)");
  return canvas;
}

export function stones(c, x, y, w, h, seed) {
  c.fillStyle = "#bfae93";
  c.fillRect(x, y, w, h);
  for (let row = 0; row * 21 < h; row++) {
    for (let k = -1; k * 42 < w + 42; k++) {
      const left = x + k * 42 + (row % 2) * 21, tone = chance(row * 31 + k * 7 + seed);
      c.fillStyle = tone < 0.5 ? `rgba(60, 36, 20, ${0.16 * (1 - tone * 2)})` : `rgba(255, 246, 225, ${0.22 * (tone * 2 - 1)})`;
      c.fillRect(Math.max(x, left), y + row * 21, Math.min(41, x + w - left), 20);
    }
    c.fillStyle = "rgba(70, 44, 28, 0.32)";
    c.fillRect(x, y + row * 21, w, 1.5);
  }
  for (let row = 0; row * 21 < h; row++) for (let k = 0; k * 42 < w + 42; k++) c.fillRect(Math.min(x + w, x + k * 42 + (row % 2) * 21), y + row * 21, 1.5, 21);
}

// A small station with the yellow sign that every Indian platform has.
// Its sign reaches 490 units to the left of x.
export function station(c, x, name, english, night) {
  c.save();
  c.translate(x, 0);
  c.lineJoin = c.lineCap = "round";
  box(c, -210, -150, 330, 142, 4, "#e9d3a6", 4);
  for (let i = 0; i < 4; i++) {
    const at = -178 + i * 76;
    c.beginPath();
    c.moveTo(at, -8);
    c.lineTo(at, -78);
    c.arc(at + 24, -78, 24, Math.PI, 0);
    c.lineTo(at + 48, -8);
    c.fillStyle = night > 0.05 ? `rgb(${mix(90, 255, night)}, ${mix(52, 196, night)}, ${mix(44, 96, night)})` : "#5a342c";
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 4;
    c.stroke();
  }
  shape(c, "M-236,-146 L-196,-206 L106,-206 L146,-146Z", "#b5482f", 4);
  for (let i = 0; i < 11; i++) line(c, [-218 + i * 33, -150, -190 + i * 27, -203], 2.5, "rgba(60, 14, 8, 0.4)");
  // tall enough to be read over the train
  for (const post of [-452, -308]) line(c, [post, 0, post, -196], 9, "#5a3a24");
  box(c, -486, -284, 212, 90, 8, "#ffc629", 5);
  c.fillStyle = INK;
  c.textAlign = "center";
  c.font = "700 39px 'Baloo 2'";
  c.fillText(name, -380, -238, 192);
  c.font = "700 20px 'Baloo 2'";
  c.fillText(english, -380, -209, 192);
  c.restore();
}
