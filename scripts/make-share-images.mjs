/**
 * Draws public/og.png (1200x630, shown when a link is shared) and
 * public/logo.png (512x512, the logo in the Organization data).
 * Run again after a brand change: node scripts/make-share-images.mjs
 */
import { chromium } from "@playwright/test";

const mark = (size) =>
  `<svg viewBox="0 0 32 32" width="${size}" height="${size}"><rect width="32" height="32" rx="8" fill="#2347E8"/><path d="M11 21L21 11M13 11h8v8" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(`<style>
  body{margin:0;width:1200px;height:630px;box-sizing:border-box;padding:80px;background:#F5F6F8;color:#0E1116;font-family:Inter,"Segoe UI",sans-serif;display:flex;flex-direction:column;justify-content:space-between}
  .brand{display:flex;align-items:center;gap:20px;font-size:38px;font-weight:600}
  h1{margin:0;font-size:84px;line-height:1.05;letter-spacing:-.035em;font-weight:700}
  p{margin:0;font-size:32px;color:#4B5563}
</style><div class="brand">${mark(64)}ApplyStraight</div>
<h1>Find fresh jobs. Apply<br>straight to the company.</h1>
<p>Tech and design jobs from company careers pages, newest first.</p>`);
await page.screenshot({ path: "public/og.png" });
await page.setViewportSize({ width: 512, height: 512 });
await page.setContent(
  `<style>body{margin:0}svg{display:block}</style>${mark(512)}`,
);
await page.screenshot({ path: "public/logo.png", omitBackground: true });
await browser.close();
