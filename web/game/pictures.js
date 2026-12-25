// The three pictures on the title board. Together they are the whole game:
// Dadi says it in English, you say or pick it in Hindi, and the track is fixed.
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

const idea = tales.crow.accepts.idea[0];

// Each one is drawn on a field of 200 by 140. The rail and its planks sit at the same height in all of them.
const RAIL = 104, ROW = RAIL + 18;
const plain = (c, x, wide) => (box(c, x, ROW - 15, wide, 30, 4, "#dba864", 3, "#93602e"));
const ease = (k) => 1 - (1 - Math.min(1, Math.max(0, k))) ** 3;

// Grandma stands behind the track. Her word breaks the plank beside her.
function breaks(c, t, solved) {
  const mended = solved !== null;
  dadi.mood = mended ? "cheer" : "proud";
  dadi.step(0.016);
  c.save();
  c.beginPath();
  c.rect(0, -10, 200, RAIL + 8);
  c.clip();
  c.translate(52, 55);
  c.scale(0.47, 0.47);
  dadi.draw(c, t, 0.6);
  c.restore();
  say(c, 104, 16 + Math.sin(t * 3) * 2, "idea!", "700 25px 'Baloo 2'", RED);
  plain(c, 4, 44), plain(c, 50, 42);
  plain(c, 178, 18);
  rails(c, RAIL, mended ? null : [96, 174]);
  if (mended) board(c, 135, ROW, 82, idea, "#ffd048", "#b87c0a", "#4a2a00", false);
  else board(c, 135, ROW + Math.abs(Math.sin(t * 9)) * 1.2, 74, "idea", "#dd4430", "#7f160d", "#fff", true);
}

// The microphone, for people who talk
function talking(c, t) {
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
}

// The train waits at the gap until you mend it.
function rolls(c, t, solved) {
  const mended = solved !== null, k = mended ? (solved < 1.4 ? ease(solved / 1.4) * 0.55 : 0.55 + ((solved - 1.4) * 0.3) % 1.5) : 0;
  const x = mended ? (k <= 1 ? 88 + k * 260 : -20 + (k - 1) * 216) : 88 + Math.sin(t * 20) * 0.5;
  plain(c, 4, 44), plain(c, 50, 42), plain(c, 178, 18);
  rails(c, RAIL, mended ? null : [96, 174]);
  if (mended) board(c, 135, ROW, 82, idea, "#ffd048", "#b87c0a", "#4a2a00", false);
  else {
    c.setLineDash([6, 5]);
    box(c, 97, ROW - 15, 76, 30, 4, null, 2.5, "#b9a57f");
    c.setLineDash([]);
    c.fillStyle = "#a08a5e";
    c.font = "700 20px 'Baloo 2'";
    c.textAlign = "center";
    c.fillText("?", 135, ROW + 7);
  }
  c.save();
  c.translate(x, RAIL - 3);
  c.scale(0.62, 0.62);
  engine(c, x * 2, 0);
  c.restore();
  for (let i = 0; i < 4; i++) {
    const a = (t * 0.5 + i / 4) % 1;
    oval(c, x - 21 - a * 14, 18 - a * 22 + 4, 4 + a * 9, 4 + a * 9, `rgba(150, 130, 110, ${0.35 * (1 - a)})`);
  }
  if (mended) for (let i = 0; i < 9; i++) {
    const a = (t * 0.9 + i / 9) % 1;
    oval(c, 98 + ((i * 53) % 76), RAIL - a * 58, 3.4 * (1 - a), 3.4 * (1 - a), i % 2 ? "#ffd048" : "#ff9d2e");
  }
}

const PICTURES = [breaks, talking, rolls];

// `solved` is the time since the visitor picked the right word, or nothing. People who will talk
// have nothing to pick here, so for them the pictures show it again and again.
export function drawPictures(canvases, t, taps = false, solved = null) {
  if (!taps) solved = t % 7 > 2.6 ? (t % 7) - 2.6 : null;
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
    if (!(taps && i === 1)) PICTURES[i](c, t, solved);
  });
}
