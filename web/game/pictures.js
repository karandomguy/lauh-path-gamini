// The two pictures on the title board. Between them is a card you can play, and together they are
// the whole game: Dadi says it in English, you know it in Hindi, and the track is fixed.
import { drawShip } from "./aliens.js";
import { INK, box, oval } from "./pen.js";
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

const PICTURES = [breaks, rolls];

// A small ship in the corner of the board
export function drawUfo(canvas, t) {
  const wide = canvas.clientWidth, sharp = Math.min(2, devicePixelRatio || 1);
  if (!wide) return;
  if (canvas.width !== Math.round(wide * sharp)) (canvas.width = Math.round(wide * sharp)), (canvas.height = Math.round(wide * sharp * 0.7));
  const c = canvas.getContext("2d");
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.scale((wide * sharp) / 100, (wide * sharp) / 100);
  c.lineCap = c.lineJoin = "round";
  drawShip(c, { x: 50 + Math.sin(t * 1.3) * 4, y: 40 + Math.sin(t * 2.1) * 3, size: 0.4, turn: Math.sin(t * 1.3 + 1) * 0.1 }, t, false, 1);
}

// `solved` is the time since the visitor picked the right word on the card between them, or nothing.
export function drawPictures(canvases, t, solved = null) {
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
    PICTURES[i](c, t, solved);
  });
}
