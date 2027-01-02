/**
 * Draws public/og.png (1200x630, shown when a link is shared),
 * public/logo.png (512x512, the logo in the Organization data),
 * public/apple-touch-icon.png (180x180, the phone home screen icon) and
 * public/favicon.ico (16, 32 and 48px, for browsers that skip the SVG).
 * Fonts come from src/theme.css, the pattern from public/lines.svg.
 * Run again after a brand change: node scripts/make-share-images.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const icon = readFileSync("public/favicon.svg", "utf8");
// The same mark without the dark square, for the dark share image.
const bare = icon
  .replace(/<rect width="100"[^>]*>/, "")
  .replace("0 0 100 100", "12 12 76 76");
const fonts = readFileSync("src/theme.css", "utf8").match(
  /@font-face\s*\{[^}]*\}/g,
);
const lines = Buffer.from(readFileSync("public/lines.svg")).toString("base64");
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(`<style>${fonts.join("\n")}
  body{margin:0;width:1200px;height:630px;box-sizing:border-box;padding:72px 80px;background:#05291C url(data:image/svg+xml;base64,${lines}) center/cover;color:#FFF;font-family:"Instrument Sans";display:flex;flex-direction:column;justify-content:space-between}
  .brand{display:flex;align-items:center;gap:18px;font:700 40px "Familjen Grotesk";text-transform:uppercase;letter-spacing:-.02em}
  .brand svg{width:64px;height:64px}
  h1{margin:0;font:700 92px/1 "Familjen Grotesk";letter-spacing:-.03em;text-transform:uppercase}
  mark{background:none;color:#A3F53D}
  p{margin:0;font-size:32px;color:#D5E5DB}
</style><div class="brand">${bare}ApplyStraight</div>
<h1>Get <mark>fresh jobs</mark>.<br><mark>Apply straight</mark> to<br>the company.</h1>
<p>Tech and design jobs from company careers pages, newest first.</p>`);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: "public/og.png" });

/** The mark alone, as a square PNG. */
async function mark(size, svg = icon) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`,
  );
  return page.screenshot({ omitBackground: true });
}
writeFileSync("public/logo.png", await mark(512));
// Phones round the corners themselves, so this one is a full square.
writeFileSync(
  "public/apple-touch-icon.png",
  await mark(180, icon.replace(' rx="12.5"', "")),
);

// An .ico file is a small index followed by the PNGs themselves.
const sizes = [16, 32, 48];
const images = [];
for (const size of sizes) images.push(await mark(size));
const head = Buffer.alloc(6 + 16 * sizes.length);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(sizes.length, 4);
let offset = head.length;
sizes.forEach((size, i) => {
  const at = 6 + 16 * i;
  head.writeUInt8(size, at);
  head.writeUInt8(size, at + 1);
  head.writeUInt16LE(1, at + 4);
  head.writeUInt16LE(32, at + 6);
  head.writeUInt32LE(images[i].length, at + 8);
  head.writeUInt32LE(offset, at + 12);
  offset += images[i].length;
});
writeFileSync("public/favicon.ico", Buffer.concat([head, ...images]));
await browser.close();
