// Small drawing helpers shared by the family and the world.
export const INK = "#2c1412";

const paths = new Map();
export const path = (d) => paths.get(d) ?? paths.set(d, new Path2D(d)).get(d);

export function shape(c, d, fill, width = 0, ink = INK) {
  if (fill) (c.fillStyle = fill), c.fill(path(d));
  if (width) (c.strokeStyle = ink), (c.lineWidth = width), c.stroke(path(d));
}
export function oval(c, x, y, rx, ry, fill, width = 0, ink = INK, turn = 0) {
  c.beginPath();
  c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), turn, 0, 7);
  if (fill) (c.fillStyle = fill), c.fill();
  if (width) (c.strokeStyle = ink), (c.lineWidth = width), c.stroke();
}
// Four numbers make a straight line, six make a curve.
export function line(c, points, width, ink = INK) {
  c.beginPath();
  c.moveTo(points[0], points[1]);
  points.length === 6 ? c.quadraticCurveTo(...points.slice(2)) : c.lineTo(points[2], points[3]);
  c.strokeStyle = ink;
  c.lineWidth = width;
  c.stroke();
}
export function box(c, x, y, w, h, r, fill, width = 0, ink = INK) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  if (fill) (c.fillStyle = fill), c.fill();
  if (width) (c.strokeStyle = ink), (c.lineWidth = width), c.stroke();
}
export const mix = (a, b, t) => a + (b - a) * t;
export const clamp = (x, low = 0, high = 1) => Math.max(low, Math.min(high, x));
// The same number always gives the same answer from 0 to 1, so hills and trees stay put.
export const chance = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
