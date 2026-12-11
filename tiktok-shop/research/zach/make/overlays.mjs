// Caption PNGs (one per word) + the end-card sign and basket badge, rendered with Playwright and TikTok Sans.
// node research/zach/make/overlays.mjs <words.json> <outdir>
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright");
const [wordsFile, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const words = JSON.parse(readFileSync(wordsFile, "utf8"));
const font = "data:font/woff2;base64," + readFileSync(new URL("../../../fonts/tiktok-sans-latin.woff2", import.meta.url)).toString("base64");
const css = `@font-face{font-family:TT;src:url(${font}) format("woff2");font-weight:100 900}
html,body{margin:0;background:transparent}*{box-sizing:border-box;font-family:TT,sans-serif}`;
const browser = await chromium.launch().catch(() => chromium.launch({ channel: "chrome" }));
const page = await browser.newPage({ viewport: { width: 1080, height: 300 } });
await page.setContent(`<style>${css}
#c{width:1080px;height:300px;display:flex;align-items:center;justify-content:center}
svg{overflow:visible}</style><div id=c><svg width=1080 height=300><text id=w x=540 y=190 text-anchor=middle
font-family=TT font-weight=900 font-size=104 fill=#fff stroke=#000 stroke-width=16 stroke-linejoin=round paint-order=stroke
style="letter-spacing:1px;filter:drop-shadow(0 6px 0 rgba(0,0,0,.35))"></text></svg></div>`);
await page.evaluate(() => document.fonts.ready);
for (let i = 0; i < words.length; i++) {
  const t = words[i].w.replace(/^["“]|["”]$/g, (q) => q).toUpperCase();
  await page.evaluate((t) => (document.getElementById("w").textContent = t), t);
  await page.locator("#c").screenshot({ path: `${out}/w${String(i).padStart(3, "0")}.png`, omitBackground: true });
}
// Hanging sign: two strings + black board with a yellow rim, "GIFT SORTED".
await page.setViewportSize({ width: 820, height: 560 });
await page.setContent(`<style>${css}
#s{position:relative;width:820px;height:560px}
.str{position:absolute;top:0;width:8px;height:300px;background:#e9e4da;border-radius:4px;box-shadow:2px 0 0 rgba(0,0,0,.15)}
#b{position:absolute;left:40px;top:280px;width:740px;height:240px;border-radius:34px;background:linear-gradient(#232323,#0b0b0b);
border:12px solid #f2c230;box-shadow:0 18px 30px rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;
color:#fff;font-weight:800;font-size:92px;letter-spacing:3px;white-space:nowrap}
.nail{position:absolute;top:296px;width:22px;height:22px;border-radius:50%;background:#f2c230}</style>
<div id=s><div class=str style="left:150px"></div><div class=str style="left:662px"></div>
<div id=b>GIFT SORTED</div><div class=nail style="left:143px"></div><div class=nail style="left:655px"></div></div>`);
await page.evaluate(() => document.fonts.ready);
await page.locator("#s").screenshot({ path: `${out}/sign.png`, omitBackground: true });
// Basket badge: orange circle with a white basket + "tap the basket".
await page.setViewportSize({ width: 640, height: 200 });
await page.setContent(`<style>${css}
#r{display:inline-flex;align-items:center;gap:22px;padding:20px}
#o{width:150px;height:150px;border-radius:50%;background:#fe5a1d;display:flex;align-items:center;justify-content:center;box-shadow:0 8px 18px rgba(0,0,0,.35)}
#t{font-weight:800;font-size:56px;color:#fff;white-space:nowrap;text-shadow:0 0 6px #000,0 0 3px #000,0 3px 0 #000}</style>
<div id=r><div id=o><svg width=92 height=92 viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
<path d="M3 9h18l-2 11H5L3 9z"/><path d="M8 9l3-6M16 9l-3-6"/><path d="M9 13v4M12 13v4M15 13v4"/></svg></div><div id=t>tap the basket</div></div>`);
await page.evaluate(() => document.fonts.ready);
await page.locator("#r").screenshot({ path: `${out}/basket.png`, omitBackground: true });
await browser.close();
console.log(`${words.length} captions + sign + basket → ${out}`);
