// The real product photo as a rounded "card" with a soft shadow, to sit on a 3D-style set (product shown exactly as it is).
// node research/zach/make/card.mjs <in.jpg> <out.png> [crop x,y,w,h] [width=900]
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright");
const [inp, out, crop, width = "900"] = process.argv.slice(2);
const src = "data:image/jpeg;base64," + readFileSync(inp).toString("base64");
const browser = await chromium.launch().catch(() => chromium.launch({ channel: "chrome" }));
const page = await browser.newPage();
const png = await page.evaluate(async ({ src, crop, W }) => {
  const img = new Image(); img.src = src; await img.decode();
  const [cx, cy, cw, ch] = crop && crop !== "-" ? crop.split(",").map(Number) : [0, 0, img.width, img.height];
  const w = W, h = Math.round((W * ch) / cw), pad = 60, r = 44;
  const c = document.createElement("canvas"); c.width = w + pad * 2; c.height = h + pad * 2;
  const g = c.getContext("2d");
  g.save(); g.shadowColor = "rgba(0,0,0,.45)"; g.shadowBlur = 40; g.shadowOffsetY = 18;
  g.beginPath(); g.roundRect(pad, pad, w, h, r); g.fillStyle = "#fff"; g.fill(); g.restore();
  g.save(); g.beginPath(); g.roundRect(pad, pad, w, h, r); g.clip(); g.drawImage(img, cx, cy, cw, ch, pad, pad, w, h); g.restore();
  return c.toDataURL("image/png");
}, { src, crop, W: Number(width) });
writeFileSync(out, Buffer.from(png.split(",")[1], "base64"));
await browser.close();
