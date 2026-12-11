// Cut a product out of a plain white photo background: flood-fill from the edges only (so white parts of the product
// itself stay solid), then feather the edge. node research/zach/make/cutout.mjs <in.jpg> <out.png> [crop x,y,w,h]
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright");
const [inp, out, crop] = process.argv.slice(2);
const src = "data:image/jpeg;base64," + readFileSync(inp).toString("base64");
const browser = await chromium.launch().catch(() => chromium.launch({ channel: "chrome" }));
const page = await browser.newPage();
const png = await page.evaluate(async ({ src, crop }) => {
  const img = new Image(); img.src = src; await img.decode();
  const [cx, cy, cw, ch] = crop ? crop.split(",").map(Number) : [0, 0, img.width, img.height];
  const c = document.createElement("canvas"); c.width = cw; c.height = ch;
  const g = c.getContext("2d"); g.drawImage(img, cx, cy, cw, ch, 0, 0, cw, ch);
  const d = g.getImageData(0, 0, cw, ch), p = d.data, seen = new Uint8Array(cw * ch);
  const white = (i) => p[i * 4] > 238 && p[i * 4 + 1] > 238 && p[i * 4 + 2] > 238;
  const q = [];
  for (let x = 0; x < cw; x++) q.push(x, (ch - 1) * cw + x);
  for (let y = 0; y < ch; y++) q.push(y * cw, y * cw + cw - 1);
  while (q.length) {
    const i = q.pop(); if (seen[i] || !white(i)) continue; seen[i] = 1;
    const x = i % cw, y = (i / cw) | 0;
    if (x > 0) q.push(i - 1); if (x < cw - 1) q.push(i + 1); if (y > 0) q.push(i - cw); if (y < ch - 1) q.push(i + cw);
  }
  // alpha: background 0; product pixels next to background get a soft edge
  for (let i = 0; i < cw * ch; i++) {
    if (seen[i]) { p[i * 4 + 3] = 0; continue; }
    const x = i % cw, y = (i / cw) | 0; let n = 0;
    for (const j of [i - 1, i + 1, i - cw, i + cw]) if (j >= 0 && j < cw * ch && seen[j]) n++;
    if (n) p[i * 4 + 3] = 150;
  }
  g.putImageData(d, 0, 0);
  return c.toDataURL("image/png");
}, { src, crop });
writeFileSync(out, Buffer.from(png.split(",")[1], "base64"));
await browser.close();
