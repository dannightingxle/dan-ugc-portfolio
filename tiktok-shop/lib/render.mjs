import { createRequire } from "node:module";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, extname } from "node:path";
import { zipSync } from "fflate";
import { ROOT, config, memes, moods } from "./store.mjs";

// Playwright is loaded with require so a global install (as in Claude's cloud sessions) is found too.
const { chromium } = createRequire(import.meta.url)("playwright");

/* Turns a product's sets into JPEG slides: each set's format becomes a list of
   slide descriptions, drawn by lib/canvas.js in headless Chromium. */

const dataUrl = (path) => {
  const type = { ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2" }[extname(path).toLowerCase()] ?? "image/jpeg";
  return `data:${type};base64,${readFileSync(path).toString("base64")}`;
};

function rand(seed, salt) {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}

/** Where an image reference points: "screenshot", "photo" / "photo:2", "scene" / "scene:1" (the product in a real
    setting, from `scene`; falls back to its photos until it has some), "meme" / "meme:shocked.jpg", "mood" /
    "mood:motorway-night.jpg" (a hook scene from moods/), "black", or a path inside tiktok-shop/. */
function resolveImage(ref, product, set, index) {
  if (!ref || ref === "black") return null;
  const photos = product.photos ?? [];
  const list = memes();
  const pick = (arr, n) => (arr.length ? arr[((n % arr.length) + arr.length) % arr.length] : null);
  let rel = null;
  if (ref === "screenshot") rel = product.screenshot;
  else if (ref === "photo") rel = pick(photos, index);
  else if (ref.startsWith("photo:")) rel = photos[Number(ref.slice(6))] ?? null;
  else if (ref === "meme") rel = set.memeFile ? `memes/${set.memeFile}` : pick(list, index) ? `memes/${pick(list, index).file}` : null;
  else if (ref.startsWith("meme:")) rel = `memes/${ref.slice(5)}`;
  else if (ref === "scene" || ref.startsWith("scene:")) {
    const scenes = product.scenes ?? [];
    const n = ref === "scene" ? index : Number(ref.slice(6));
    rel = scenes.length ? pick(scenes, n) : pick(photos, n);
  } else if (ref === "mood") {
    // Until moods/ has pictures, one of the product's own scenes (or photos) stands in, so a set never comes out on
    // black or on a meme that doesn't fit its line.
    const m = moods();
    const own = product.scenes?.length ? product.scenes : photos;
    rel = set.moodFile ? `moods/${set.moodFile}` : m.length ? `moods/${pick(m, index).file}` : pick(own, index + 2);
  }
  else if (ref.startsWith("mood:")) rel = `moods/${ref.slice(5)}`;
  else rel = ref;
  if (!rel) return null;
  const abs = join(ROOT, rel);
  if (!existsSync(abs)) throw new Error(`Missing picture: tiktok-shop/${rel}`);
  return abs;
}

/** A set as slide descriptions. Formats: "meme" (the 3-slide default), "duo" (landscape meme + product photo) or
    "slides" (each slide written out; a slide can be "landscape": true). */
export function slidesFor(product, set, index) {
  const seed = set.id;
  const img = (ref) => {
    const p = resolveImage(ref, product, set, index);
    return p ? dataUrl(p) : null;
  };
  const fill = (t) => fillPrice(t, product);
  if ((set.format ?? "meme") === "meme") {
    set = { ...set, meme: fill(set.meme), deal: fill(set.deal), gift: fill(set.gift), cta: fill(set.cta) };
    const meme = img("meme");
    const photo = img("photo");
    return [
      meme
        ? { bg: meme, fit: "contain", zoom: 1 + rand(seed, 1) * 0.05, texts: [{ text: set.meme, size: 66 }] }
        : { bg: photo, fit: "product", photoAt: 0.58, zoom: 0.86 + rand(seed, 1) * 0.06, texts: [{ text: set.meme, at: 0.17, size: 70 }] },
      product.screenshot
        ? { bg: img("screenshot"), fit: "screenshot", zoom: 1 + rand(seed, 3) * 0.04, circle: product.priceSpot ?? null, texts: [{ text: set.deal, at: product.priceSpot ? "price" : 0.4, size: 68 }] }
        : // No shop screenshot yet: the next product photo with the real price on it.
          {
            bg: img(`photo:${(index + 1) % Math.max(1, product.photos?.length ?? 1)}`),
            fit: "product",
            photoAt: 0.5,
            zoom: 0.92 + rand(seed, 3) * 0.06,
            texts: [
              { text: set.deal, at: 0.17, size: 68 },
              { text: priceLine(product), at: 0.83, size: 64 },
            ],
          },
      {
        bg: photo,
        fit: "cover",
        photoAt: 0.5,
        zoom: 1 + rand(seed, 5) * 0.08,
        shiftX: rand(seed, 6),
        texts: [
          { text: set.gift, at: 0.15 + rand(seed, 11) * 0.04, size: 68 },
          { text: set.cta, at: 0.82 + rand(seed, 12) * 0.04, size: 62 },
        ],
      },
    ];
  }
  if (set.format === "duo") {
    // Two slides, as @shoppytokky2 does it: a landscape meme with one big line, then a cosy product photo with the gift
    // line and the call to action. The meme is set.memeFile (in memes/), else the set's turn through memes.json.
    const meme = img("meme");
    const photo = img("photo");
    return [
      meme
        ? { bg: meme, width: 1600, height: 900, fit: "cover", zoom: 1 + rand(seed, 1) * 0.04, shiftX: 0.5, texts: [{ text: fill(set.meme), at: 0.5, size: 78, width: 0.8 }] }
        : { bg: photo, fit: "product", photoAt: 0.58, zoom: 0.86 + rand(seed, 1) * 0.06, texts: [{ text: fill(set.meme), at: 0.17, size: 70 }] },
      {
        bg: img(`photo:${(index + 1) % Math.max(1, product.photos?.length ?? 1)}`) ?? photo,
        fit: "cover",
        photoAt: 0.5,
        zoom: 1 + rand(seed, 5) * 0.08,
        shiftX: rand(seed, 6),
        texts: [
          { text: fill(set.gift), at: 0.14 + rand(seed, 11) * 0.04, size: 62 },
          { text: fill(set.cta), at: 0.8 + rand(seed, 12) * 0.04, size: 56 },
        ],
      },
    ];
  }
  return (set.slides ?? []).map((s, i) => {
    const bgRef = s.split ? "black" : (s.image ?? "black");
    const fit = s.fit ?? (bgRef === "screenshot" ? "screenshot" : bgRef.startsWith("meme") ? "contain" : "cover");
    const texts = [];
    // A slide's (or the whole set's) text look: "classic" outline (default), or the quieter native ones, "plain",
    // "whitebox", "yellow", which are drawn smaller.
    const style = s.style ?? set.style;
    const small = style && style !== "classic";
    if (s.text) texts.push({ text: fill(s.text), at: s.at ?? (s.circle ? "price" : 0.3), size: s.size ?? (small ? 50 : 66), box: s.box, x: s.x, width: s.width, style });
    if (s.text2) texts.push({ text: fill(s.text2), at: s.at2 ?? 0.7, size: s.size2 ?? (small ? 46 : 58), box: s.box2, x: s.x2, width: s.width2, style });
    // Any number of extra lines, each placed anywhere: [{ text, at, x, width, size, box, style }] (e.g. a label over each of two doors).
    for (const t of s.texts ?? []) texts.push({ style, ...t, text: fill(t.text), size: t.size ?? (small ? 46 : 52) });
    const sticker =
      s.sticker && product.screenshot && product.priceBar
        ? { src: img("screenshot"), crop: { y0: product.priceBar[0], y1: product.priceBar[1] }, at: typeof s.sticker === "object" ? (s.sticker.at ?? 0.32) : 0.32, width: 0.82 }
        : null;
    return {
      bg: img(bgRef),
      ...(s.landscape ? { width: 1600, height: 900 } : {}),
      fit,
      zoom: 1 + rand(seed, 20 + i) * 0.05,
      shiftX: rand(seed, 40 + i),
      dim: s.dim ?? 0,
      photoAt: s.photoAt,
      chat: s.chat ?? null,
      notify: s.notify ? { ...s.notify, text: fill(s.notify.text) } : null,
      comments: s.comments ? { ...s.comments, items: (s.comments.items ?? []).map((c) => ({ ...c, text: fill(c.text) })) } : null,
      search: s.search ? { ...s.search, query: fill(s.search.query), answer: fill(s.search.answer) } : null,
      // "mine's better": two pictures stacked, e.g. ["grey", "photo:1"]; "grey" (or any "#rrggbb") is a flat panel.
      split: s.split ? s.split.map((ref) => (ref === "grey" || ref.startsWith("#") ? { bg: null, color: ref === "grey" ? null : ref } : { bg: img(ref) })) : null,
      circle: s.circle ? (product.priceSpot ?? null) : null,
      sticker,
      texts,
    };
  });
}

/** Whether slides show prices. Off by default: prices change hourly, posts go live hours after they're made and stay
    up for years, and TikTok Shop gives violations for prices that no longer exist. The product link shows the live price. */
let forced = null;
export const pricesOnSlides = () => forced ?? config().priceOnSlides === true;
/** Prices on for this run only (the price lane, which checks them right before posting live). */
export const forcePrices = (on) => {
  forced = on;
};

/** The price line on a slide ("£14.99 ❌ now £4.34 ✅"), or "" when prices are off. */
export const priceLine = (p) =>
  !pricesOnSlides() ? "" : (p.priceLine ?? (p.wasPrice ? `${p.wasPrice} ❌ now ${p.price} ✅` : p.price ? `Now ${p.price} ✅` : ""));

/** Days to go, worked out when the slide is drawn (the night before it posts): {daysToXmas} ("5 days"), or
    {daysTo:2027-02-14}. A date that has passed leaves the line as it is, so check sets after the date are retired. */
export function fillDays(t, now = new Date()) {
  const ukToday = new Date(now.toLocaleString("en-US", { timeZone: "Europe/London" }));
  ukToday.setHours(0, 0, 0, 0);
  return t.replace(/\{daysTo(?:Xmas|:(\d{4}-\d{2}-\d{2}))\}/g, (all, date) => {
    const target = date ? new Date(`${date}T00:00:00`) : new Date(ukToday.getFullYear(), 11, 25);
    const n = Math.round((target - ukToday) / 864e5);
    return n < 0 ? all : n === 0 ? "0 days" : n === 1 ? "1 day" : `${n} days`;
  });
}

/** Fill {price} in a slide's text. With prices off, a line that was just a price is dropped, and one that was a price
    pointing down ("{price} 👇👇") becomes "link below 👇👇". */
export function fillPrice(text, product) {
  const t = fillDays(String(text ?? ""));
  if (!t.includes("{price}")) return t;
  if (pricesOnSlides()) return t.replace("{price}", priceLine(product)).trim();
  const rest = t.replace("{price}", "").trim();
  if (/^👇+$/u.test(rest)) return "link below 👇👇";
  if (!rest || /^[\p{Extended_Pictographic}\s\uFE0F]+$/u.test(rest)) return "";
  return rest;
}

export const captionOf = (set) => [set.caption?.trim(), (set.hashtags ?? []).map((h) => `#${h}`).join(" ")].filter(Boolean).join(" ");

/** Draw these sets; returns [{ set, files: [path, …] }]. Also writes captions.txt, a zip and a preview sheet. */
export async function renderSets(product, sets, outDir) {
  mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch().catch(() => chromium.launch({ channel: "chrome" }));
  try {
    const page = await browser.newPage();
    await page.setContent("<!doctype html><meta charset=utf-8><body></body>");
    await page.addScriptTag({ content: readFileSync(join(ROOT, "lib/canvas.js"), "utf8") });
    const fontOk = await page.evaluate((src) => window.loadFont(src), dataUrl(join(ROOT, "fonts/tiktok-sans-latin.woff2")));
    if (!fontOk) console.warn("TikTok Sans didn't load - using the system font.");

    const done = [];
    const zip = {};
    const notes = [];
    for (const set of sets) {
      const index = product.sets.findIndex((s) => s.id === set.id);
      const specs = slidesFor(product, set, index);
      const dir = `set-${String(index + 1).padStart(2, "0")}-${set.id}`;
      mkdirSync(join(outDir, dir), { recursive: true });
      const files = [];
      for (const [i, spec] of specs.entries()) {
        const url = await page.evaluate(([sp, seed]) => window.drawSlide(sp, seed), [spec, `${set.id}-${i}`]);
        const buf = Buffer.from(url.split(",")[1], "base64");
        const file = join(outDir, dir, `${i + 1}.jpg`);
        writeFileSync(file, buf);
        zip[`${dir}/${i + 1}.jpg`] = new Uint8Array(buf);
        files.push(file);
      }
      notes.push(`${dir}: ${captionOf(set)}`);
      done.push({ set, files });
    }
    const captions = notes.join("\n") + "\n";
    writeFileSync(join(outDir, "captions.txt"), captions);
    zip["captions.txt"] = new TextEncoder().encode(captions);
    const zipPath = join(outDir, `${product.id}.zip`);
    writeFileSync(zipPath, zipSync(zip, { level: 0 }));

    // One picture with every slide small, to check the lot at a glance.
    const thumbs = done.map((d) => d.files.map((f) => dataUrl(f)));
    const sheet = await page.evaluate(async (rows) => {
      const tw = 216, th = 384, gap = 12, cols = Math.max(...rows.map((r) => r.length));
      const c = document.createElement("canvas");
      c.width = cols * (tw + gap) + gap;
      c.height = rows.length * (th + gap) + gap;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#ddd";
      ctx.fillRect(0, 0, c.width, c.height);
      for (const [r, row] of rows.entries())
        for (const [i, src] of row.entries()) {
          const img = new Image();
          img.src = src;
          await img.decode();
          // Landscape slides sit whole in their cell, letterboxed, as TikTok shows them.
          const k = Math.min(tw / img.width, th / img.height);
          const w = img.width * k, h = img.height * k;
          ctx.fillStyle = "#000";
          ctx.fillRect(gap + i * (tw + gap), gap + r * (th + gap), tw, th);
          ctx.drawImage(img, gap + i * (tw + gap) + (tw - w) / 2, gap + r * (th + gap) + (th - h) / 2, w, h);
        }
      return c.toDataURL("image/jpeg", 0.8);
    }, thumbs);
    const sheetPath = join(outDir, "preview.jpg");
    writeFileSync(sheetPath, Buffer.from(sheet.split(",")[1], "base64"));
    return { done, zipPath, sheetPath };
  } finally {
    await browser.close();
  }
}
