/* Runs inside headless Chromium (see render.mjs). Draws one slide at TikTok
   photo size (1080 x 1920) from a plain description:

   { bg: "<image data URL>" | null, fit: "contain" | "cover" | "fill" | "product" | "screenshot",
     photoAt,                            // product fit: where the photo sits (0-1 down the frame)
     zoom, shiftX,                       // small per-set variation
     texts: [{ text, at, size }],        // at = 0-1 down the frame
     circle: { x, y } | null,            // red ring + arrow, as 0-1 of the picture
     sticker: { src, crop: {y0, y1}, at, width } | null  // a band of a picture (the shop price bar) laid on top
   }

   Text is TikTok Sans, white with a black outline, like text added in the app. */

const W = 1080;
const H = 1920;
const FONT = "TikTok Sans";
const RED = "#f0261d";

function rand(seed, salt) {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}

function load(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image failed to load"));
    img.src = src;
  });
}

function wrap(ctx, text, max) {
  const lines = [];
  for (const para of String(text).split("\n")) {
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

function caption(ctx, text, y, size) {
  if (!text || !String(text).trim()) return;
  const max = W - 160;
  const font = (s) => `700 ${s}px "${FONT}", "Helvetica Neue", Arial, sans-serif`;
  ctx.font = font(size);
  let lines = wrap(ctx, text, max);
  while (lines.length > 5 && size > 36) {
    size -= 4;
    ctx.font = font(size);
    lines = wrap(ctx, text, max);
  }
  const lh = size * 1.18;
  const top = Math.min(H - 80 - (lines.length - 1) * lh, Math.max(80, y - ((lines.length - 1) * lh) / 2));
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.miterLimit = 2;
  lines.forEach((l, i) => {
    ctx.strokeStyle = "#000";
    ctx.lineWidth = size * 0.16;
    ctx.strokeText(l, W / 2, top + i * lh);
    ctx.fillStyle = "#fff";
    ctx.fillText(l, W / 2, top + i * lh);
  });
}

function ring(ctx, x, y, seed) {
  ctx.save();
  ctx.strokeStyle = RED;
  ctx.fillStyle = RED;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = 9;
  const rx = 150 + rand(seed, 7) * 30;
  const ry = 62 + rand(seed, 8) * 14;
  ctx.beginPath();
  for (let a = 0; a <= Math.PI * 2.15; a += 0.05) {
    const wob = 1 + Math.sin(a * 3 + rand(seed, 9) * 6) * 0.03;
    const px = x + Math.cos(a - 0.6) * rx * wob;
    const py = y + Math.sin(a - 0.6) * ry * wob + a * 2;
    if (a === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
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
  ctx.beginPath();
  ctx.moveTo(tipX + Math.cos(ang) * 22, tipY + Math.sin(ang) * 22);
  ctx.lineTo(tipX + Math.cos(ang + 2.5) * 52, tipY + Math.sin(ang + 2.5) * 52);
  ctx.lineTo(tipX + Math.cos(ang - 2.5) * 52, tipY + Math.sin(ang - 2.5) * 52);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Returns the slide as a JPEG data URL. */
window.drawSlide = async function drawSlide(spec, seed) {
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);
  const img = spec.bg ? await load(spec.bg) : null;
  const zoom = spec.zoom ?? 1;
  // Where text goes by default: across the picture's lower middle when it doesn't fill the frame.
  let area = { top: 0, height: H };
  let spot = null;

  if (img && spec.fit === "contain") {
    const s = Math.min(W / img.width, H / img.height) * zoom;
    const w = img.width * s;
    const h = img.height * s;
    ctx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
    area = { top: (H - h) / 2, height: h };
  } else if (img && spec.fit === "screenshot") {
    // Full width, the circled price kept about 60% down the frame.
    const s = (W / img.width) * zoom;
    const h = img.height * s;
    const want = spec.circle ?? { x: 0.5, y: 0.5 };
    let top = h > H ? H * (0.56 + rand(seed, 4) * 0.08) - want.y * h : (H - h) / 2;
    if (h > H) top = Math.min(0, Math.max(H - h, top));
    const left = (W - img.width * s) / 2;
    ctx.drawImage(img, left, top, img.width * s, h);
    if (spec.circle) spot = { x: left + spec.circle.x * img.width * s, y: top + spec.circle.y * h };
  } else if (img && (spec.fit === "product" || (spec.fit !== "fill" && img.width / img.height > 0.75))) {
    // A square shop photo: blurred, darkened copy filling the frame, the photo itself whole on top.
    const sb = Math.max(W / img.width, H / img.height) * 1.15;
    ctx.save();
    ctx.filter = "blur(40px) brightness(0.55)";
    ctx.drawImage(img, (W - img.width * sb) / 2, (H - img.height * sb) / 2, img.width * sb, img.height * sb);
    ctx.restore();
    const s = (W * 0.94 * zoom) / img.width;
    const w = img.width * s;
    const h = img.height * s;
    const top = H * (spec.photoAt ?? 0.5) - h / 2;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.4)";
    ctx.shadowBlur = 40;
    ctx.beginPath();
    ctx.roundRect((W - w) / 2, top, w, h, 28);
    ctx.clip();
    ctx.drawImage(img, (W - w) / 2, top, w, h);
    ctx.restore();
    area = { top, height: h };
  } else if (img) {
    const s = Math.max(W / img.width, H / img.height) * zoom;
    const w = img.width * s;
    const h = img.height * s;
    ctx.drawImage(img, (W - w) * (spec.shiftX ?? 0.5), (H - h) / 2, w, h);
  }
  if (spec.dim) {
    ctx.fillStyle = `rgba(0,0,0,${spec.dim})`;
    ctx.fillRect(0, 0, W, H);
  }

  if (spec.sticker) {
    const st = await load(spec.sticker.src);
    // Only a band of the picture (e.g. the shop's price bar): crop.y0 to crop.y1, as 0-1 of its height.
    const sy = st.height * (spec.sticker.crop?.y0 ?? 0);
    const sh = st.height * (spec.sticker.crop?.y1 ?? 1) - sy;
    const w = W * (spec.sticker.width ?? 0.82);
    const h = (sh / st.width) * w;
    const x = (W - w) / 2;
    const y = H * (spec.sticker.at ?? 0.3) - h / 2;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.35)";
    ctx.shadowBlur = 30;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 22);
    ctx.fillStyle = "#fff";
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 22);
    ctx.clip();
    ctx.drawImage(st, 0, sy, st.width, sh, x, y, w, h);
    ctx.restore();
  }

  if (spot) ring(ctx, spot.x, spot.y, seed);

  for (const t of spec.texts ?? []) {
    let y;
    if (typeof t.at === "number") y = H * t.at;
    else if (t.at === "price" && spot) y = Math.max(220, Math.min(spot.y - 520, H * 0.36));
    else y = area.height < H * 0.9 ? area.top + area.height * 0.62 : H * 0.45;
    caption(ctx, t.text, y, t.size ?? 66);
  }
  return c.toDataURL("image/jpeg", 0.9);
};

window.loadFont = async function loadFont(src) {
  const face = new FontFace(FONT, `url(${src})`, { weight: "300 900" });
  await face.load();
  document.fonts.add(face);
  return document.fonts.check(`700 60px "${FONT}"`);
};
