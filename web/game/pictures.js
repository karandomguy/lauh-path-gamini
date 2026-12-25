// The three pictures on the title board. Together they are the whole game:
// Dadi says it in English, you say or tap it in Hindi, and the track is fixed.
import { INK, box, line, oval } from "./pen.js";
import { Person } from "./people.js";
import { tales } from "./text.js";
import { engine } from "./train.js";

const RED = "#c9301f";
const dadi = Object.assign(new Person("dadi"), { mood: "proud" });

function say(c, x, y, text, font, ink) {
  c.font = font;
  const wide = c.measureText(text).width + 24;
  c.beginPath();
  c.moveTo(x + 8, y + 34);
  c.lineTo(x - 14, y + 52);
  c.lineTo(x + 26, y + 36);
  c.fillStyle = "#fffaf0";
  c.strokeStyle = INK;
  c.lineWidth = 3;
  c.lineJoin = "round";
  c.fill();
  c.stroke();
  box(c, x, y, wide, 40, 14, "#fffaf0", 3);
  c.fillRect(x + 10, y + 32, 15, 6);
  c.fillStyle = ink;
  c.textAlign = "left";
  c.fillText(text, x + 12, y + 29);
}

function board(c, x, y, wide, text, face, edge, ink, cracked) {
  c.save();
  c.translate(x, y);
  if (cracked) {
    for (const side of [-1, 1]) {
      c.save();
      c.rotate(side * 0.08);
      c.beginPath();
      c.moveTo(side * 2, -15);
      for (const [a, b] of [[7, -8], [0, 0], [7, 6], [3, 15]]) c.lineTo(side * a, b);
      c.lineTo((side * wide) / 2, 15);
      c.lineTo((side * wide) / 2, -15);
      c.closePath();
      c.fillStyle = face;
      c.fill();
      c.strokeStyle = edge;
      c.lineWidth = 3;
      c.stroke();
      c.restore();
    }
  } else box(c, -wide / 2, -15, wide, 30, 4, face, 3, edge);
  c.fillStyle = ink;
  c.font = "700 18px 'Baloo 2'";
  c.textAlign = "center";
  c.fillText(text, 0, 6, wide - 10);
  c.restore();
}
const rails = (c, y, gap) => {
  for (const [a, b] of gap ? [[0, gap[0]], [gap[1], 200]] : [[0, 200]]) (c.fillStyle = "#4a3a33"), c.fillRect(a, y, b - a, 3), (c.fillStyle = "#c7ced1"), c.fillRect(a, y - 3, b - a, 3);
};

const [idea, stones] = ["idea", "stones"].map((english) => tales.crow.accepts[english][0]);

// Each one is drawn on a field of 200 by 140.
const PICTURES = [
  (c, t) => {
    c.save();
    c.translate(58, 72);
    c.scale(0.5, 0.5);
    dadi.step(0.016);
    dadi.draw(c, t, 0.6);
    c.restore();
    say(c, 104, 10 + Math.sin(t * 3) * 2, "idea!", "700 25px 'Baloo 2'", RED);
    rails(c, 107, [98, 172]);
    board(c, 135, 121, 72, "idea", "#dd4430", "#7f160d", "#fff", true);
  },
  (c, t) => {
    for (let i = 0; i < 3; i++) {
      const k = (t * 0.7 + i / 3) % 1;
      oval(c, 56, 78, 30 + k * 34, 30 + k * 34, null, 3, `rgba(201, 48, 31, ${0.55 * (1 - k)})`);
    }
    oval(c, 56, 78, 33, 33, RED, 4);
    box(c, 47, 56, 18, 30, 9, "#fff8e6");
    c.beginPath();
    c.arc(56, 76, 16, 0.15, Math.PI - 0.15);
    c.strokeStyle = "#fff8e6";
    c.lineWidth = 4;
    c.stroke();
    line(c, [56, 92, 56, 100], 4, "#fff8e6");
    say(c, 98, 12 + Math.sin(t * 3 + 2) * 2, `${idea}!`, "400 25px 'Yatra One'", "#1d6b45");
  },
  (c, t) => {
    const k = (t % 3.2) / 3.2, x = -10 + k * 330;
    rails(c, 107);
    board(c, 104, 121, 86, idea, "#ffd048", "#b87c0a", "#4a2a00", false);
    c.save();
    c.translate(x, 104);
    c.scale(0.5, 0.5);
    engine(c, x * 2, 0);
    c.restore();
    for (let i = 0; i < 9; i++) {
      const a = (t * 0.9 + i / 9) % 1;
      oval(c, 68 + ((i * 53) % 76), 108 - a * 58, 3.4 * (1 - a), 3.4 * (1 - a), i % 2 ? "#ffd048" : "#ff9d2e");
    }
  },
];

function button(c, x, y, wide, text, down) {
  if (!down) box(c, x, y + 5, wide, 42, 10, "#93660a", 0);
  box(c, x, y + (down ? 5 : 0), wide, 42, 10, "#ffc629", 3);
  c.fillStyle = INK;
  c.font = "400 25px 'Yatra One'";
  c.textAlign = "center";
  c.fillText(text, x + wide / 2, y + 30 + (down ? 5 : 0), wide - 14);
}

// The second picture for people who tap
function tapping(c, t) {
  const k = (t % 1.8) / 1.8, down = k > 0.5 && k < 0.7, away = Math.min(1, Math.abs(k - 0.6) / 0.34);
  button(c, 14, 6, 92, stones, false);
  button(c, 62, 60, 100, idea, down);
  c.save();
  c.translate(132 + away * 14, 91 + away * 9);
  c.rotate(-0.3);
  box(c, -13, 12, 34, 26, 10, "#fffaf0", 3);
  box(c, -6.5, -12, 13, 38, 6.5, "#fffaf0", 3);
  c.fillStyle = "#fffaf0";
  c.fillRect(-4.5, 12, 22, 14);
  c.restore();
}

export function drawPictures(canvases, t, taps = false) {
  const sharp = Math.min(2, devicePixelRatio || 1);
  canvases.forEach((canvas, i) => {
    const wide = canvas.clientWidth, tall = (wide * 140) / 200;
    if (!wide) return;
    if (canvas.width !== Math.round(wide * sharp)) (canvas.width = Math.round(wide * sharp)), (canvas.height = Math.round(tall * sharp));
    const c = canvas.getContext("2d");
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, canvas.width, canvas.height);
    c.scale((wide * sharp) / 200, (wide * sharp) / 200);
    c.lineCap = c.lineJoin = "round";
    (taps && i === 1 ? tapping : PICTURES[i])(c, t);
  });
}
