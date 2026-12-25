// The family. Each face is drawn around its own middle, about 80 units from
// nose to chin, and slides between a few moods.
import { INK, chance, clamp, line, mix, oval, shape } from "./pen.js";

export const NAMES = { dadi: "दादी", mummy: "मम्मी", chintu: "चिंटू", papa: "पापा", sharma: "शर्मा जी" };
// What each one calls out while floating away, and the verb that fits them.
export const LAST_WORDS = { sharma: "अरे, मेरी चाय!", papa: "मेरा अख़बार!", chintu: "मज़ा आ गया!", mummy: "खाना खा लेना!", dadi: "अपनी भाषा मत भूलना!" };
export const GONE = { sharma: "गए", papa: "गए", chintu: "गया", mummy: "गईं", dadi: "गईं" };
export const SAFE = { sharma: "लौट आए", papa: "लौट आए", chintu: "लौट आया", mummy: "लौट आईं" };

// brow: -1 sad, 1 angry. smile: -1 to 1. talk: how far the mouth moves. cool: dark glasses.
const MOODS = {
  calm: { brow: 0.05, eye: 1, smile: 0.45, wide: 24, open: 0, talk: 0, shut: 0, cool: 0 },
  tell: { brow: -0.25, eye: 1.05, smile: 0.6, wide: 26, open: 0.24, talk: 0.3, shut: 0 },
  proud: { brow: -0.6, eye: 1, smile: 1, wide: 34, open: 0.24, talk: 0.12, shut: 0, cool: 1 },
  worry: { brow: -0.8, eye: 1.25, smile: -0.5, wide: 16, open: 0.14, talk: 0, shut: 0 },
  whisper: { brow: -0.35, eye: 0.85, smile: 0.1, wide: 12, open: 0.14, talk: 0.16, shut: 0 },
  shout: { brow: 0.9, eye: 1.05, smile: -0.3, wide: 34, open: 0.62, talk: 0.38, shut: 0 },
  cheer: { brow: -0.2, eye: 1, smile: 1, wide: 36, open: 0.55, talk: 0.25, shut: 1 },
  cry: { brow: -1, eye: 0.6, smile: -1, wide: 28, open: 0.4, talk: 0.3, shut: -1 },
};
const SKIN = { dadi: "#e2ae84", mummy: "#dea070", chintu: "#d8986a", papa: "#c68b58", sharma: "#d09767" };
const SHADE = { dadi: "#c99269", mummy: "#c38658", chintu: "#bd7f53", papa: "#aa7343", sharma: "#b57e50" };

export class Person {
  constructor(who) {
    this.who = who;
    this.mood = "calm";
    this.face = { ...MOODS.calm };
    this.seed = chance(who.length * 7 + who.charCodeAt(0)) * 10;
  }
  step(dt) {
    const k = 1 - Math.exp(-dt * 11);
    for (const part in this.face) this.face[part] = mix(this.face[part], MOODS[this.mood][part] ?? 0, k);
  }
  // look: -1 left, 1 right. body: false leaves out the shoulders.
  draw(c, t, look = 0) {
    const f = this.face, time = t + this.seed;
    const open = clamp(f.open + f.talk * Math.sin(time * 17) * Math.sin(time * 5.3), 0, 1);
    const blink = Math.sin(time * 0.9) > 0.992 ? 0.1 : 1;
    c.save();
    c.lineCap = c.lineJoin = "round";
    PEOPLE[this.who](c, { ...f, eye: f.eye * blink, open, look, t: time, skin: SKIN[this.who], shade: SHADE[this.who] });
    if (f.shut < -0.5) tears(c, time);
    c.restore();
  }
}

function head(c, f, w, h) {
  const chin = h + f.open * 12, outline = new Path2D();
  outline.moveTo(-w, -18);
  outline.bezierCurveTo(-w - 4, -h - 4, w + 4, -h - 4, w, -18);
  outline.bezierCurveTo(w, 34, w * 0.66, chin, 0, chin);
  outline.bezierCurveTo(-w * 0.66, chin, -w, 34, -w, -18);
  outline.closePath();
  c.fillStyle = f.skin;
  c.fill(outline);
  c.save();
  c.clip(outline);
  oval(c, w * 0.98, 24, w * 0.46, h * 1.1, f.shade);
  c.restore();
  c.strokeStyle = INK;
  c.lineWidth = 5;
  c.stroke(outline);
  for (const side of [-1, 1]) oval(c, side * w * 0.58, 26, 12, 8, "rgba(214, 72, 60, 0.28)");
}

function eyes(c, f, { apart = 27, y = -10, size = 1, brow = 7.5, ink = INK } = {}) {
  for (const side of [-1, 1]) {
    const x = side * apart;
    if (f.shut > 0.5) line(c, [x - 15 * size, y + 6, x, y - 15 * size, x + 15 * size, y + 6], 5.5);
    else if (f.shut < -0.5) line(c, [x - 14 * size, y - 2, x, y + 13 * size, x + 14 * size, y - 2], 5.5);
    else {
      oval(c, x, y, 15 * size, 17 * size * f.eye, "#fffdf6", 4);
      if (f.eye > 0.3) {
        oval(c, x + f.look * 6 * size, y + 1, 7.4 * size, 7.4 * size, "#24100e");
        oval(c, x + f.look * 6 * size - 2.4, y - 2, 2.2, 2.2, "#fff");
      }
    }
    const top = y - 30 * size, inner = f.brow * 12, outer = -f.brow * 6;
    line(c, [x - 21, top + (side < 0 ? outer : inner), x, top - 6, x + 21, top + (side < 0 ? inner : outer)], brow, ink);
  }
}

function mouth(c, f, y, { gap = false, scale = 1 } = {}) {
  const w = f.wide * scale, o = f.open, corner = y - f.smile * 8, top = y + f.smile * 9 - o * 13, low = y + f.smile * 15 + o * 60 + 3, lips = new Path2D();
  lips.moveTo(-w, corner);
  lips.quadraticCurveTo(0, top, w, corner);
  lips.quadraticCurveTo(w * 0.55, low, 0, low);
  lips.quadraticCurveTo(-w * 0.55, low, -w, corner);
  lips.closePath();
  c.fillStyle = "#4f0f17";
  c.fill(lips);
  if (o > 0.12) {
    c.save();
    c.clip(lips);
    oval(c, 0, low - 3, w * 0.62, 8 + o * 17, "#e5676a");
    c.beginPath();
    c.moveTo(-w, corner - 4);
    c.quadraticCurveTo(0, top - 4, w, corner - 4);
    c.lineTo(w, corner + 4 + o * 7);
    c.quadraticCurveTo(0, top + 9 + o * 13, -w, corner + 4 + o * 7);
    c.fillStyle = "#fffaf0";
    c.fill();
    if (gap) (c.fillStyle = "#4f0f17"), c.fillRect(-1, top - 6, 11, 22 + o * 13);
    c.restore();
  }
  c.strokeStyle = INK;
  c.lineWidth = 4.5;
  c.stroke(lips);
}

const nose = (c, w) => line(c, [-w * 0.4, 2, -w - 4, 24, 3, 24], 4);

function tears(c, t) {
  for (const side of [-1, 1]) {
    for (const [width, ink] of [[11, "#58b8ee"], [3.5, "#c9efff"]]) {
      c.beginPath();
      for (let i = 0; i < 9; i++) c.lineTo(side * (28 + i * 1.6) + Math.sin(t * 13 + i) * 1.6, 2 + i * 9);
      c.strokeStyle = ink;
      c.lineWidth = width;
      c.stroke();
    }
  }
}

const PEOPLE = {
  dadi(c, f) {
    shape(c, "M-112,170 C-124,90 -112,20 -78,-38 C-52,-104 52,-104 78,-38 C112,20 124,90 112,170Z", "#f7f3ea", 5);
    line(c, [-86, -8, -112, 80, -110, 168], 8, "#2c62a8");
    line(c, [86, -8, 112, 80, 110, 168], 8, "#2c62a8");
    shape(c, "M-88,170 C-60,96 60,96 88,170Z", "#a4683b", 5);
    head(c, f, 60, 80);
    shape(c, "M0,-74 C-44,-78 -70,-46 -62,4 C-54,-24 -38,-46 0,-54 C38,-46 54,-24 62,4 C70,-46 44,-78 0,-74Z", "#dfdad2", 4);
    for (const side of [-1, 1]) {
      line(c, [side * 14, -68, side * 40, -58, side * 52, -26], 2.5, "#b9b2a8");
      line(c, [side * 42, 36, side * 46, 46, side * 40, 58], 3);
    }
    eyes(c, f, { apart: 28, y: -6, size: 1.22, brow: 6, ink: "#a7a098" });
    // Dark glasses, for when she is proud of her English
    for (const side of [-1, 1]) {
      oval(c, side * 28, -5, 27, 26, f.cool > 0.04 ? `rgba(18, 10, 16, ${f.cool * 0.96})` : "rgba(214, 240, 245, 0.16)", 5.5, "#33251f");
      line(c, [side * 28 - 13, -14, side * 28 - 1, -22], 3 + f.cool * 2, "rgba(255, 255, 255, 0.85)");
    }
    line(c, [-3, -8, 3, -8], 5, "#33251f");
    nose(c, 8);
    oval(c, -11, 20, 3.2, 3.2, "#ffd34d", 1.5);
    mouth(c, f, 46, { scale: 0.86 });
  },
  mummy(c, f) {
    shape(c, "M-98,170 C-100,120 -70,108 -30,100 L30,100 C70,108 100,120 98,170Z", "#b81f58", 5);
    shape(c, "M-98,170 C-104,130 -90,112 -60,106 C-24,114 26,140 52,170Z", "#0f8f6d", 5);
    line(c, [-56, 108, 20, 132, 48, 168], 8, "#f4b62a");
    oval(c, 48, -66, 31, 29, "#1d1516", 4.5);
    for (let i = 0; i < 9; i++) oval(c, 48 + Math.cos(i * 0.7) * 29, -66 + Math.sin(i * 0.7) * 27, 8, 8, i % 2 ? "#fff7ea" : "#ffb01f", 2);
    oval(c, 0, -14, 74, 76, "#1d1516");
    shape(c, "M-19,60 L-19,104 C-8,116 8,116 19,104 L19,60Z", f.shade, 4);
    head(c, f, 62, 82);
    shape(c, "M0,-76 C-46,-80 -76,-44 -66,14 C-58,-20 -42,-46 0,-56 C42,-46 58,-20 66,14 C76,-44 46,-80 0,-76Z", "#1d1516");
    line(c, [0, -76, 0, -58], 5, "#d3221c");
    oval(c, 0, -38, 6.5, 6.5, "#cf1620");
    eyes(c, f);
    nose(c, 8);
    oval(c, 10, 19, 3.6, 3.6, "#ffd34d", 1.6);
    mouth(c, f, 46);
    for (const side of [-1, 1]) {
      c.save();
      c.translate(side * 64, 22);
      c.rotate(Math.sin(f.t * 3 + side) * 0.12);
      shape(c, "M0,0 L-9,20 L9,20Z", "#ffc933", 3);
      c.restore();
    }
  },
  chintu(c, f) {
    shape(c, "M-84,170 C-84,126 -66,108 -28,100 L28,100 C66,108 84,126 84,170Z", "#f6f6f1", 5);
    shape(c, "M-9,110 L9,110 L14,170 L-14,170Z", "#c7202d", 4);
    line(c, [-12, 148, 12, 136], 6, "#ffc62b");
    shape(c, "M-16,60 L-16,102 C-6,110 6,110 16,102 L16,60Z", f.shade, 4);
    for (const side of [-1, 1]) oval(c, side * 68, 4, 18, 21, f.skin, 4.5), oval(c, side * 70, 6, 8, 11, f.shade);
    head(c, f, 65, 76);
    shape(c, "M-68,-14 C-74,-50 -62,-74 -48,-80 L-54,-102 L-28,-88 L-20,-112 L2,-92 L20,-114 L28,-88 L54,-100 L48,-78 C64,-70 74,-46 68,-14 C60,-40 48,-48 34,-54 L22,-38 L8,-56 L-10,-38 L-22,-56 L-42,-40 C-56,-36 -64,-26 -68,-14Z", "#221614", 4.5);
    eyes(c, f, { apart: 28, y: -8, size: 1.1 });
    nose(c, 6);
    mouth(c, f, 44, { gap: true });
  },
  papa(c, f) {
    shape(c, "M-104,170 C-106,126 -78,110 -34,102 L34,102 C78,110 106,126 104,170Z", "#eef0ea", 5);
    shape(c, "M-80,170 C-80,140 -76,122 -66,112 L-22,104 L0,150 L22,104 L66,112 C76,122 80,140 80,170Z", "#7d1f2d", 5);
    shape(c, "M-21,60 L-21,104 L0,126 L21,104 L21,60Z", f.shade, 4);
    for (const side of [-1, 1]) oval(c, side * 64, 2, 13, 18, f.skin, 4.5);
    head(c, f, 64, 86);
    shape(c, "M-66,-6 C-80,-66 -44,-94 6,-92 C56,-92 80,-56 66,-6 C62,-26 56,-40 44,-48 C6,-38 -30,-50 -44,-62 C-54,-46 -62,-26 -66,-6Z", "#201817", 4);
    eyes(c, f, { brow: 10 });
    nose(c, 12);
    mouth(c, f, 54);
    shape(c, "M0,33 C-12,24 -34,28 -50,46 C-34,50 -14,50 0,42 C14,50 34,50 50,46 C34,28 12,24 0,33Z", "#201817", 3);
  },
  sharma(c, f) {
    shape(c, "M-92,170 C-92,128 -72,110 -28,102 L28,102 C72,110 92,128 92,170Z", "#4a6785", 5);
    shape(c, "M-80,40 C-96,-60 -50,-108 0,-108 C50,-108 96,-60 80,40 C74,92 38,112 0,112 C-38,112 -74,92 -80,40Z", "#8a3a2a", 5);
    for (let i = -3; i < 4; i++) line(c, [i * 20, -100, i * 25, 0, i * 18, 104], 2.5, "rgba(40, 10, 5, 0.3)");
    line(c, [-84, -56, 0, -76, 84, -56], 13, "#e9b949");
    oval(c, 0, -116, 16, 15, "#e9b949", 4.5);
    c.scale(0.88, 0.86);
    head(c, f, 58, 80);
    eyes(c, f, { apart: 25, y: -14, size: 1.05 });
    nose(c, 13);
    mouth(c, f, 50, { scale: 0.9 });
    for (const side of [-1, 1]) line(c, [side * 24, 38 - f.open * 3, side * 10, 30 - f.open * 3, side, 37 - f.open * 3], 4.5);
  },
};
