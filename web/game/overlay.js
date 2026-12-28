// What floats above the picture: who is still on board, how far you have come,
// and Dadi showing off her English.
import { INK, box, clamp, line, oval } from "./pen.js";
import { text } from "./text.js";
import { COACH, ENGINE, FAMILY } from "./track.js";

const RED = "#c9301f";

// `route` is { at, stops }: 1.5 means halfway through the second level. `beat` is the score of a friend.
// `badge` is { times, was, since }: how many times your points count, and since when.
export function hud(c, world, track, { score, beat, route, badge }, t) {
  const { narrow, w, people } = world, r = narrow ? 17 : 27, gap = narrow ? 39 : 63, y = narrow ? 28 : 46;
  FAMILY.forEach((who, i) => {
    const x = (narrow ? 24 : 46) + i * gap, here = track.coaches.includes(who);
    c.save();
    oval(c, x, y, r + 3, r + 3, here ? "#e8b03a" : "#6d655c", 2.5);
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    c.clip();
    c.fillStyle = here ? "#bfe0d6" : "#4b4550";
    c.fillRect(x - r, y - r, r * 2, r * 2);
    c.translate(x, y + r * 0.16);
    c.scale(r / 98, r / 98);
    people[who].draw(c, t, 0.4);
    if (!here) (c.fillStyle = "rgba(30, 20, 44, 0.62)"), c.fillRect(-160, -160, 320, 340);
    c.restore();
    if (!here) {
      c.save();
      c.translate(x, y);
      c.scale(r / 27, r / 27);
      c.beginPath();
      c.arc(0, -2, 15, Math.PI, 0);
      c.quadraticCurveTo(7, -7, 0, -2);
      c.quadraticCurveTo(-7, -7, -15, -2);
      c.fillStyle = "#fff4d8";
      c.fill();
      for (const at of [-14, 0, 14]) line(c, [at, -2, 0, 15], 1.8, "#fff4d8");
      c.restore();
    }
  });

  // the route, with a stop for every level and a small engine on it
  const from = narrow ? 222 : w - 330, to = w - (narrow ? 20 : 40), { at, stops } = route, place = (n) => from + ((to - from) * clamp(n, 0, stops)) / stops;
  c.lineCap = "round";
  line(c, [from, y, to, y], 9, "rgba(30, 16, 12, 0.55)");
  line(c, [from, y, place(at), y], 5, "#ffd048");
  c.textAlign = "center";
  for (let n = 0; n <= stops; n++) {
    const big = narrow ? 6 : 12;
    oval(c, place(n), y, big, big, n <= at ? "#ffc629" : "#fff4d8", 3);
    if (!narrow && n) {
      c.font = "700 14px 'Baloo 2'";
      c.fillStyle = INK;
      c.fillText(n, place(n), y + 5);
    }
  }
  const x = place(at), up = narrow ? 13 : 24;
  box(c, x - 14, y - up - 9, 25, 16, 5, RED, 2.6);
  oval(c, x - 7, y - up + 8, 4, 4, INK);
  oval(c, x + 5, y - up + 8, 4, 4, INK);

  c.textAlign = narrow ? "left" : "right";
  c.lineJoin = "round";
  c.lineWidth = 6;
  c.strokeStyle = "rgba(30, 16, 12, 0.8)";
  c.fillStyle = "#fff8e6";
  c.font = `700 ${narrow ? 19 : 27}px 'Baloo 2'`;
  const [sx, sy] = narrow ? [12, y + 42] : [to + 12, y + 46];
  c.strokeText(`${score} points`, sx, sy);
  c.fillText(`${score} points`, sx, sy);
  streak(c, narrow ? sx + c.measureText(`${score} points`).width + 26 : sx - c.measureText(`${score} points`).width - 40, sy - (narrow ? 6 : 9), narrow ? 17 : 24, badge, track.now, t);
  if (!beat) return;
  const goal = score > beat ? "You beat your friend!" : `${beat} to beat`, below = sy + (narrow ? 20 : 27);
  c.font = `700 ${narrow ? 15 : 20}px 'Baloo 2'`;
  c.fillStyle = "#ffd048";
  c.strokeText(goal, sx, below);
  c.fillText(goal, sx, below);
}

// Beside the points: ×2, ×3 or ×4 while you get every word right. With the first miss it falls off.
const HEAT = { 2: "#ffc629", 3: "#ff9d2e", 4: "#ff5a3c" };
function streak(c, x, y, size, { times, was, since }, now, t) {
  const age = now - since, lost = times < was && age < 1;
  if (times < 2 && !lost) return;
  const show = lost ? was : times, pop = lost ? 1 : age < 0.3 ? 1 + 1.1 * Math.sin((age / 0.3) * Math.PI) : 1 + (show - 1) * 0.02 * Math.sin(t * (5 + show * 2));
  c.save();
  if (lost) c.globalAlpha = 1 - age;
  c.translate(x + (lost ? age * 14 : 0), y + (lost ? 260 * age * age : 0));
  c.rotate(-0.1 + (lost ? age * 2.4 : 0));
  c.scale(pop, pop);
  c.font = `700 ${size}px 'Baloo 2'`;
  box(c, -size * 0.95, -size * 0.72, size * 1.9, size * 1.44, size * 0.42, lost ? "#8d8078" : HEAT[show], 3.4);
  c.fillStyle = INK;
  c.textAlign = "center";
  c.fillText(`×${show}`, 0, size * 0.36);
  c.restore();
}

// The faster you answer, the more the air rushes past.
export function wind(c, { w, deck, view }, travelled, speed, heat) {
  const strong = clamp((heat - 1) / 5) * clamp((speed - 90) / 260);
  if (strong < 0.03) return;
  c.save();
  c.lineCap = "round";
  for (let i = 0; i < 11; i++) {
    const long = (90 + ((i * 53) % 130)) * view.scale, y = deck - (24 + ((i * 97) % 300)) * view.scale, x = w + long - ((travelled * (1.2 + (i % 3) * 0.24) + i * 331) % (w + long * 2));
    line(c, [x, y, x + long, y], 2 + (i % 2), `rgba(255, 252, 240, ${strong * (0.3 + (i % 3) * 0.12)})`);
  }
  c.restore();
}

// The edges of the picture turn red as the time runs out. `left` goes from 1 to 0.
export function danger(c, { w, h }, left, t) {
  if (left > 0.42) return;
  const edge = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.56);
  edge.addColorStop(0, "rgba(200, 20, 10, 0)");
  edge.addColorStop(1, `rgba(200, 20, 10, ${(0.72 - Math.max(0, left)) * (0.8 + 0.2 * Math.sin(t * 13))})`);
  c.fillStyle = edge;
  c.fillRect(0, 0, w, h);
}

export function bubble(c, px, py, text, size, font, ink, pop, left = false) {
  c.save();
  c.translate(px, py);
  c.scale(pop, pop);
  c.font = font;
  const wide = c.measureText(text).width + size * 1.3, tall = size * 1.8, side = left ? -1 : 1;
  c.beginPath();
  c.moveTo(side * size * 0.7, -tall * 0.1);
  c.lineTo(side * -size * 0.3, size * 0.5);
  c.lineTo(side * size * 1.6, -tall * 0.2);
  c.fillStyle = "#fffaf0";
  c.strokeStyle = INK;
  c.lineWidth = 4;
  c.lineJoin = "round";
  c.fill();
  c.stroke();
  const x = left ? -size * 0.3 - wide : size * 0.3;
  box(c, x, -tall, wide, tall, size * 0.7, "#fffaf0", 4);
  c.fillRect(left ? -size * 1.5 : size * 0.8, -8, size * 0.7, 9);
  c.fillStyle = ink;
  c.textAlign = "left";
  c.fillText(text, x + size * 0.65, -tall * 0.3);
  c.restore();
}

// Last words, from under the parachute
export function farewell(c, world) {
  for (const { who, x, y, age, open } of world.fallen) {
    if (open < 1) continue;
    const [px, py] = world.place(x + 66, y - 84), size = world.narrow ? 22 : 36;
    bubble(c, px, py, text.lastWords[who], size, `400 ${size}px 'Yatra One'`, INK, clamp((age - 1.12) / 0.12));
  }
}

// What somebody on the train says, now and then: { who, words, since }
export function chat(c, world, track) {
  const { chat } = world, age = chat ? track.now - chat.since : 9, long = chat?.long ?? 2;
  if (age > long) return;
  const seat = track.front - ENGINE - COACH * (track.coaches.indexOf(chat.who) + 0.5), size = world.narrow ? 17 : 25, [px, py] = world.place(seat + 12, -142);
  bubble(c, px, py, chat.words, size, `700 ${size}px 'Baloo 2'`, INK, age < 0.16 ? (age / 0.16) * 1.1 : 1 - clamp((age - long + 0.2) / 0.2), px > world.w * 0.6);
}

// Dadi's favourite moment: { english, since }
export function boast(c, world, track, said) {
  const age = track.now - said.since;
  if (age > 2.4) return;
  const [x, y] = world.mouth(track), [px, py] = world.place(x + 26, y - 66), size = world.narrow ? 24 : 42;
  const pop = age < 0.18 ? (age / 0.18) * 1.12 : 1 - clamp((age - 2.2) / 0.2);
  bubble(c, px, py, `${said.english}!`, size, `700 ${size}px 'Baloo 2'`, RED, pop, world.narrow ? false : true);
}
