"use client";

/* Draws a 3-slide set at TikTok photo size (1080 x 1920): the reaction meme
   with the FOMO line, the shop screenshot with the price circled, and the
   product shot with who it's for and where to buy. TikTok's own font, white
   with a black outline, like text added in the app. Each set gets a slightly
   different crop so no two posts are pixel-identical. */

export const W = 1080;
export const H = 1920;
const FONT = "TikTok Sans";
const RED = "#f0261d";

let fontReady: Promise<void> | null = null;
export function loadFont() {
  return (fontReady ??= (async () => {
    try {
      const face = new FontFace(FONT, "url(/fonts/tiktok-sans-latin.woff2)", { weight: "300 900" });
      await face.load();
      document.fonts.add(face);
    } catch {
      // The system's bold sans is close enough.
    }
  })());
}

const images = new Map<string, Promise<HTMLImageElement>>();
export function loadImage(url: string): Promise<HTMLImageElement> {
  let p = images.get(url);
  if (!p) {
    p = new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => {
        images.delete(url);
        reject(new Error("A picture didn't load - refresh the page and try again."));
      };
      img.src = url;
    });
    images.set(url, p);
  }
  return p;
}

/** A number from 0 to 1 that's always the same for the same seed. */
function rand(seed: string, salt: number) {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10_000) / 10_000;
}

/** Fill the frame with a picture (cropping the edges), zoomed in a touch by `zoom`. */
function cover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, zoom = 1, shiftX = 0.5, shiftY = 0.5) {
  const s = Math.max(W / img.width, H / img.height) * zoom;
  const w = img.width * s;
  const h = img.height * s;
  ctx.drawImage(img, (W - w) * shiftX, (H - h) * shiftY, w, h);
}

/** The whole picture on black, as TikTok shows a photo that isn't 9:16. */
function contain(ctx: CanvasRenderingContext2D, img: HTMLImageElement, zoom = 1) {
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);
  const s = Math.min(W / img.width, H / img.height) * zoom;
  const w = img.width * s;
  const h = img.height * s;
  ctx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
  return { top: (H - h) / 2, height: h };
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number) {
  const lines: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > max && line) {
        lines.push(line);
        line = word;
      } else line = test;
    }
    if (line) lines.push(line);
  }
  return lines;
}

/** TikTok-style text: white, black outline, centred on (x, y). */
function caption(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, max = W - 160) {
  if (!text.trim()) return;
  ctx.font = `700 ${size}px "${FONT}", "Helvetica Neue", Arial, sans-serif`;
  let lines = wrap(ctx, text, max);
  // Keep long lines on screen: shrink until it fits in 5 lines.
  while (lines.length > 5 && size > 36) {
    size -= 4;
    ctx.font = `700 ${size}px "${FONT}", "Helvetica Neue", Arial, sans-serif`;
    lines = wrap(ctx, text, max);
  }
  const lh = size * 1.18;
  const top = y - ((lines.length - 1) * lh) / 2;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.miterLimit = 2;
  lines.forEach((l, i) => {
    ctx.strokeStyle = "#000";
    ctx.lineWidth = size * 0.16;
    ctx.strokeText(l, x, top + i * lh);
    ctx.fillStyle = "#fff";
    ctx.fillText(l, x, top + i * lh);
  });
}

/** A hand-drawn-looking red ring round the price and an arrow pointing at it from above. */
function circlePrice(ctx: CanvasRenderingContext2D, x: number, y: number, seed: string) {
  ctx.save();
  ctx.strokeStyle = RED;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = 9;
  const rx = 150 + rand(seed, 7) * 30;
  const ry = 62 + rand(seed, 8) * 14;
  ctx.beginPath();
  // A little more than one turn, slightly off, like it was drawn with a finger.
  for (let a = 0; a <= Math.PI * 2.15; a += 0.05) {
    const wob = 1 + Math.sin(a * 3 + rand(seed, 9) * 6) * 0.03;
    const px = x + Math.cos(a - 0.6) * rx * wob;
    const py = y + Math.sin(a - 0.6) * ry * wob + a * 2;
    if (a === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
  // The arrow: from up and to the right (or left), ending just above the ring.
  const side = rand(seed, 10) > 0.5 ? 1 : -1;
  const tipX = x + side * rx * 0.25;
  const tipY = y - ry - 18;
  const tailX = tipX + side * 120;
  const tailY = Math.max(40, tipY - 300);
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.moveTo(tailX, tailY);
  ctx.quadraticCurveTo(tailX - side * 10, (tailY + tipY) / 2, tipX, tipY);
  ctx.stroke();
  const ang = Math.atan2(tipY - (tailY + tipY) / 2, tipX - (tailX - side * 10));
  ctx.fillStyle = RED;
  ctx.beginPath();
  ctx.moveTo(tipX + Math.cos(ang) * 22, tipY + Math.sin(ang) * 22);
  ctx.lineTo(tipX + Math.cos(ang + 2.5) * 52, tipY + Math.sin(ang + 2.5) * 52);
  ctx.lineTo(tipX + Math.cos(ang - 2.5) * 52, tipY + Math.sin(ang - 2.5) * 52);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export type SetImages = {
  meme: HTMLImageElement | null;
  screenshot: HTMLImageElement | null;
  photo: HTMLImageElement | null;
};

export type SetWords = { meme: string; deal: string; gift: string; cta: string };

/** The three slides of one set, as canvases. */
export function drawSet(imgs: SetImages, words: SetWords, priceSpot: { x: number; y: number } | null, seed: string): HTMLCanvasElement[] {
  const make = () => {
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    return [c, c.getContext("2d")!] as const;
  };

  // 1: the reaction meme, whole, on black; the line across the middle of it.
  const [c1, x1] = make();
  if (imgs.meme) {
    const { top, height } = contain(x1, imgs.meme, 1 + rand(seed, 1) * 0.05);
    caption(x1, words.meme, W / 2, height >= H * 0.9 ? H * (0.42 + rand(seed, 2) * 0.1) : top + height * 0.62, 66);
  } else if (imgs.photo) {
    cover(x1, imgs.photo, 1.1, rand(seed, 1), 0.5);
    x1.fillStyle = "rgba(0,0,0,0.45)";
    x1.fillRect(0, 0, W, H);
    caption(x1, words.meme, W / 2, H * 0.45, 70);
  } else {
    x1.fillStyle = "#000";
    x1.fillRect(0, 0, W, H);
    caption(x1, words.meme, W / 2, H * 0.45, 70);
  }

  // 2: the shop screenshot, full width, the price kept in view, circled.
  const [c2, x2] = make();
  x2.fillStyle = "#000";
  x2.fillRect(0, 0, W, H);
  if (imgs.screenshot) {
    const img = imgs.screenshot;
    const zoom = 1 + rand(seed, 3) * 0.04;
    const s = (W / img.width) * zoom;
    const h = img.height * s;
    const spot = priceSpot ?? { x: 0.5, y: 0.6 };
    // Put the price about 60% of the way down the frame, without showing past the picture's edges.
    let top = h > H ? H * (0.56 + rand(seed, 4) * 0.08) - spot.y * h : (H - h) / 2;
    if (h > H) top = Math.min(0, Math.max(H - h, top));
    const left = (W - img.width * s) / 2;
    x2.drawImage(img, left, top, img.width * s, h);
    const px = left + spot.x * img.width * s;
    const py = top + spot.y * h;
    if (priceSpot) circlePrice(x2, px, py, seed);
    caption(x2, words.deal, W / 2, Math.max(220, Math.min(py - 520, H * 0.36)), 68);
  } else {
    caption(x2, words.deal, W / 2, H * 0.45, 70);
  }

  // 3: the product shot, who it's for near the top, where to buy lower down.
  const [c3, x3] = make();
  if (imgs.photo) cover(x3, imgs.photo, 1 + rand(seed, 5) * 0.08, rand(seed, 6), 0.5);
  else {
    x3.fillStyle = "#000";
    x3.fillRect(0, 0, W, H);
  }
  caption(x3, words.gift, W / 2, H * (0.26 + rand(seed, 11) * 0.06), 68);
  caption(x3, words.cta, W / 2, H * (0.66 + rand(seed, 12) * 0.06), 60);

  return [c1, c2, c3];
}

export function toBlob(c: HTMLCanvasElement, quality = 0.9): Promise<Blob> {
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't make the picture."))), "image/jpeg", quality));
}
