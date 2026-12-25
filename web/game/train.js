// The engine, the coaches and what happens to a coach that is lost.
import { INK, box, line, oval, shape } from "./pen.js";
import { text } from "./text.js";

const PAINT = { dadi: "#2c62a8", mummy: "#b81f58", chintu: "#e08a1e", papa: "#8a2331", sharma: "#4a6785" };
const BRASS = "#e8b03a", STEEL = "#c9d2d6", GREEN = "#1f5a50", DARK = "#16302e", RED = "#a92a1f";

function wheel(c, x, r, turn, spokes) {
  c.save();
  c.translate(x, -r);
  c.rotate(turn);
  oval(c, 0, 0, r, r, "#3a1512", 3.4);
  oval(c, 0, 0, r - 4, r - 4, null, 3, RED);
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2;
    line(c, [0, 0, Math.cos(a) * (r - 4), Math.sin(a) * (r - 4)], 2.4, RED);
  }
  oval(c, 0, 0, r * 0.24, r * 0.24, BRASS, 1.6);
  c.restore();
}

// The nose is at x = 0 and the wheels stand on y = 0.
export function engine(c, travelled, night) {
  const turn = travelled / 23, pin = [Math.cos(turn) * 12, Math.sin(turn) * 12];
  c.save();
  c.lineJoin = c.lineCap = "round";
  // tender
  box(c, -286, -76, 66, 54, 4, GREEN, 3.4);
  shape(c, "M-282,-76 L-274,-88 L-262,-84 L-252,-92 L-240,-85 L-230,-88 L-224,-76Z", "#1a1413", 3);
  box(c, -278, -60, 50, 22, 3, null, 2, BRASS);
  wheel(c, -268, 13, travelled / 13, 5);
  wheel(c, -238, 13, travelled / 13, 5);
  line(c, [-222, -20, -208, -20], 5);
  // frame and small wheels
  box(c, -208, -33, 196, 10, 3, "#5d1713", 3);
  wheel(c, -50, 12, travelled / 12, 5);
  wheel(c, -22, 12, travelled / 12, 5);
  for (const x of [-184, -134, -84]) wheel(c, x, 23, turn, 8);
  line(c, [-184 + pin[0], -23 + pin[1], -84 + pin[0], -23 + pin[1]], 7);
  line(c, [-184 + pin[0], -23 + pin[1], -84 + pin[0], -23 + pin[1]], 4, STEEL);
  line(c, [-84 + pin[0], -23 + pin[1], -44, -27], 6);
  line(c, [-84 + pin[0], -23 + pin[1], -44, -27], 3, STEEL);
  box(c, -48, -38, 38, 20, 5, RED, 3);
  // boiler
  const shine = c.createLinearGradient(0, -102, 0, -50);
  shine.addColorStop(0, "#3f8a7b");
  shine.addColorStop(0.32, GREEN);
  shine.addColorStop(1, "#0f2f2b");
  box(c, -160, -102, 118, 52, 8, shine, 3.4);
  box(c, -52, -101, 40, 50, 4, DARK, 3.4);
  for (const x of [-68, -100, -132]) line(c, [x, -101, x, -51], 4, BRASS);
  box(c, -210, -54, 204, 7, 3, RED, 3);
  // the bullet nose with its silver star
  shape(c, "M-14,-102 C4,-100 13,-88 13,-76 C13,-64 4,-52 -14,-50Z", "#dfe6e6", 3.4);
  for (const [x, y] of [[-14, -98], [-13, -88], [-13, -76], [-13, -64], [-14, -54]]) shape(c, `M12,-76 L${x},${y - 3} L${x},${y + 3}Z`, GREEN);
  oval(c, 11, -76, 4, 4, BRASS, 2);
  // chimney, dome, whistle, lamp
  shape(c, "M-50,-100 L-45,-126 L-23,-126 L-18,-100Z", DARK, 3.4);
  box(c, -50, -133, 32, 9, 3, BRASS, 3);
  shape(c, "M-100,-101 C-100,-122 -72,-122 -72,-101Z", BRASS, 3);
  line(c, [-118, -102, -118, -114], 4, BRASS);
  box(c, -14, -116, 15, 15, 4, "#2b1a14", 3);
  oval(c, 0, -108, 5, 7, night > 0.05 ? "#fff3b0" : "#f7e3a0", 2);
  // cab
  box(c, -212, -122, 58, 70, 4, RED, 3.4);
  box(c, -201, -108, 34, 26, 4, night > 0.3 ? "#ffd97a" : "#bfe2dd", 3);
  box(c, -221, -131, 76, 11, 5, "#2b1a14", 3);
  box(c, -152, -84, 78, 19, 3, BRASS, 2.4);
  c.fillStyle = INK;
  c.font = "700 13px 'Baloo 2'";
  c.textAlign = "center";
  c.fillText(text.name, -113, -70, 72);
  // cowcatcher
  shape(c, "M2,-24 L30,-3 L-8,-3 L-8,-24Z", RED, 3);
  for (let i = 0; i < 3; i++) line(c, [1 + i * 6, -20 + i * 5, 1 + i * 8, -4], 2);
  c.restore();
}

// Drawn around the middle of the coach, with the wheels on y = 0.
export function coach(c, person, travelled, t, look) {
  c.save();
  c.lineJoin = c.lineCap = "round";
  const bounce = person.mood === "cheer" ? -Math.abs(Math.sin(t * 9 + person.seed)) * 9 : person.mood === "shout" || person.mood === "cry" ? Math.sin(t * 34) * 1.4 : Math.sin(t * 2.4 + person.seed) * 1.4;
  c.save();
  c.translate(0, -88 + bounce);
  c.scale(0.44, 0.44);
  person.draw(c, t, look);
  c.restore();
  line(c, [-66, -18, 66, -18], 5);
  wheel(c, -34, 12, travelled / 12, 5);
  wheel(c, 34, 12, travelled / 12, 5);
  box(c, -57, -58, 114, 42, 7, PAINT[person.who], 3.6);
  box(c, -61, -62, 122, 9, 4, "#f6e7c4", 3);
  c.fillStyle = "#fff4d8";
  c.font = "700 21px 'Baloo 2'";
  c.textAlign = "center";
  c.fillText(text.called[person.who], 0, -29, 106);
  c.restore();
}

export function parachute(c, open) {
  if (open <= 0) return;
  c.save();
  c.translate(0, -150);
  c.scale(open, open);
  for (const x of [-92, -46, 0, 46, 92]) line(c, [x, -52, x * 0.32, 76], 2.4, "#4a3226");
  const colours = ["#fff4d8", RED, "#fff4d8", BRASS, "#fff4d8", GREEN];
  for (let i = 0; i < 6; i++) {
    const a = Math.PI + (i / 6) * Math.PI, b = a + Math.PI / 6;
    c.beginPath();
    c.moveTo(0, -150);
    c.quadraticCurveTo(Math.cos(a) * 92, -140 + Math.sin(a) * 6, Math.cos(a) * 96, -52);
    c.quadraticCurveTo((Math.cos(a) + Math.cos(b)) * 48, -38, Math.cos(b) * 96, -52);
    c.quadraticCurveTo(Math.cos(b) * 92, -140 + Math.sin(b) * 6, 0, -150);
    c.fillStyle = colours[i];
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 3;
    c.stroke();
  }
  c.restore();
}
