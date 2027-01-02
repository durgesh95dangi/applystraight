// Draws public/lines.svg: stepped lines like the height lines on a map,
// climbing to the top right like the arrow in the logo.
// Run from the repo root: node scripts/make-home-lines.mjs
import { writeFileSync } from "node:fs";

const CELL = 20;
const COLS = 96;
const ROWS = 44;
const STEP = 0.19;

const height = (x, y) => {
  const u = x / COLS;
  const v = y / ROWS;
  const hill = (cx, cy, r, h) =>
    h * Math.exp(-(((u - cx) * 2.2) ** 2 + (v - cy) ** 2) / r);
  return (
    0.9 * (u + (1 - v) * 0.55) +
    hill(0.1, 0.42, 0.09, 0.85) +
    hill(0.9, 0.62, 0.12, 0.95) -
    hill(0.52, 0.95, 0.16, 0.6) +
    0.07 * Math.sin(u * 21 + v * 5) +
    0.06 * Math.cos(v * 13 - u * 9)
  );
};
const level = (x, y) => Math.floor(height(x, y) / STEP);

// A line runs between two neighbours that are on different levels.
let path = "";
for (let x = 1; x < COLS; x++)
  for (let y = 0; y < ROWS; y++) {
    if (level(x, y) === level(x - 1, y)) continue;
    const from = y;
    while (y + 1 < ROWS && level(x, y + 1) !== level(x - 1, y + 1)) y++;
    path += `M${x * CELL} ${from * CELL}v${(y - from + 1) * CELL}`;
  }
for (let y = 1; y < ROWS; y++)
  for (let x = 0; x < COLS; x++) {
    if (level(x, y) === level(x, y - 1)) continue;
    const from = x;
    while (x + 1 < COLS && level(x + 1, y) !== level(x + 1, y - 1)) x++;
    path += `M${from * CELL} ${y * CELL}h${(x - from + 1) * CELL}`;
  }

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${COLS * CELL}" height="${ROWS * CELL}" fill="none" stroke="#24604A" shape-rendering="crispEdges"><path d="${path}"/></svg>\n`;
writeFileSync("public/lines.svg", svg);
console.log(`lines.svg ${(svg.length / 1024).toFixed(1)} KB`);
