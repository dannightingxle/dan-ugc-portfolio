/* Runs inside headless Chromium (see render.mjs). Draws one slide at TikTok
   photo size (1080 x 1920) from a plain description:

   { bg: "<image data URL>" | null, fit: "contain" | "cover" | "fill" | "product" | "screenshot",
     photoAt,                            // product fit: where the photo sits (0-1 down the frame)
     zoom, shiftX,                       // small per-set variation
     width, height,                      // canvas size: 1080 x 1920 by default; 1600 x 900 for a landscape meme slide
     texts: [{ text, at, size, x, width, box }],  // at = 0-1 down the frame; x = 0-1 across (centre); width = 0-1 of the
                                         // frame to wrap in; box = white text on a red label (the shop "Someone's…" look)
     circle: { x, y } | null,            // red ring + arrow, as 0-1 of the picture
     sticker: { src, crop: {y0, y1}, at, width } | null  // a band of a picture (the shop price bar) laid on top
     chat: { name, time, color, messages: [{ me, text }] }  // a text conversation filling the slide
     notify: { from, text, time, at, color }               // a phone notification banner
     comments: { count, at, items: [{ name, text, likes, color, reply }] }  // a comment sheet over the photo (the
                                         // "I'm not spending £50 on my man" / "neither am I" hook); generic look
     search: { query, answer, time }     // a phone web search with a short answer box (the "when is Christmas" hook);
                                         // **words** in the answer get a red pill. Generic look, no search-engine branding.
     split: [{ bg, color }, { bg, color }] | null  // the "mine's better" comparison: two halves stacked (top / bottom),
                                         // each a whole photo on a blurred copy of itself, or a flat colour when bg is null
   }

   Text is TikTok Sans, white with a black outline, like text added in the app. A text's `style` picks one of the
   app's other text looks: "plain" (small white text with a soft shadow), "whitebox" (black text on a white label,
   one label per line) or "yellow" (stacked yellow text with a thin outline). Default "classic" (the outline). */

let W = 1080;
let H = 1920;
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

function caption(ctx, text, y, size, opt = {}) {
  if (!text || !String(text).trim()) return;
  if (opt.style && opt.style !== "classic") return styled(ctx, text, y, size, opt);
  const cx = W * (opt.x ?? 0.5);
  const max = opt.width ? W * opt.width : W - 160;
  const font = (s) => `700 ${s}px "${FONT}", "Helvetica Neue", Arial, sans-serif`;
  ctx.font = font(size);
  let lines = wrap(ctx, text, max);
  while (lines.length > 5 && size > 36) {
    size -= 4;
    ctx.font = font(size);
    lines = wrap(ctx, text, max);
  }
  const lh = size * (opt.box ? 1.3 : 1.18);
  const top = Math.min(H - 80 - (lines.length - 1) * lh, Math.max(80, y - ((lines.length - 1) * lh) / 2));
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.miterLimit = 2;
  if (opt.box) {
    // One red label behind all the lines, like TikTok's "Label" text style.
    const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + size * 0.9;
    const h = lines.length * lh + size * 0.35;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.25)";
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.roundRect(cx - w / 2, top - lh / 2 - size * 0.18, w, h, size * 0.28);
    ctx.fillStyle = RED;
    ctx.fill();
    ctx.restore();
  }
  lines.forEach((l, i) => {
    if (!opt.box) {
      ctx.strokeStyle = "#000";
      ctx.lineWidth = size * 0.16;
      ctx.strokeText(l, cx, top + i * lh);
    }
    ctx.fillStyle = "#fff";
    ctx.fillText(l, cx, top + i * lh);
  });
}

/** The app's quieter text looks: small, native-looking lines ("plain", "whitebox", "yellow"). */
function styled(ctx, text, y, size, opt) {
  const cx = W * (opt.x ?? 0.5);
  const max = opt.width ? W * opt.width : W - 220;
  const weight = opt.style === "plain" ? 600 : 700;
  const font = (s) => `${weight} ${s}px "${FONT}", "Helvetica Neue", Arial, sans-serif`;
  ctx.font = font(size);
  let lines = wrap(ctx, text, max);
  while (lines.length > 6 && size > 30) {
    size -= 3;
    ctx.font = font(size);
    lines = wrap(ctx, text, max);
  }
  const lh = size * (opt.style === "whitebox" ? 1.32 : 1.22);
  const top = Math.min(H - 80 - (lines.length - 1) * lh, Math.max(80, y - ((lines.length - 1) * lh) / 2));
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  if (opt.style === "whitebox") {
    // One white label per line, joined, like TikTok's background text.
    ctx.save();
    for (const [i, l] of lines.entries()) {
      const w = ctx.measureText(l).width + size * 0.7;
      ctx.beginPath();
      ctx.roundRect(cx - w / 2, top + i * lh - lh / 2 - 1, w, lh + 2, size * 0.22);
      ctx.fillStyle = "#fff";
      ctx.fill();
    }
    ctx.restore();
  }
  lines.forEach((l, i) => {
    const ly = top + i * lh;
    if (opt.style === "whitebox") {
      ctx.fillStyle = "#000";
      ctx.fillText(l, cx, ly);
    } else if (opt.style === "yellow") {
      ctx.strokeStyle = "#000";
      ctx.lineWidth = size * 0.18;
      ctx.strokeText(l, cx, ly);
      ctx.fillStyle = "#ffd60a";
      ctx.fillText(l, cx, ly);
    } else {
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.75)";
      ctx.shadowBlur = size * 0.35;
      ctx.shadowOffsetY = 2;
      ctx.fillStyle = "#fff";
      ctx.fillText(l, cx, ly);
      ctx.restore();
    }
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


const UI = `-apple-system, "Helvetica Neue", Arial, sans-serif`;

function rounded(ctx, x, y, w, h, r, fill) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

/** A text conversation, as a full slide: { name, time, messages: [{ me, text }] }. Generic look, no app branding. */
function drawChat(ctx, chat) {
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#000";
  ctx.font = `600 40px ${UI}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(chat.time ?? "10:24", 70, 70);
  ctx.textAlign = "right";
  ctx.fillText("●●● ▮", W - 60, 70);
  // Header: back arrow, avatar, name.
  ctx.fillStyle = "#f6f6f6";
  ctx.fillRect(0, 120, W, 230);
  ctx.fillStyle = "#e2e2e2";
  ctx.fillRect(0, 349, W, 2);
  ctx.fillStyle = "#0a84ff";
  ctx.font = `400 90px ${UI}`;
  ctx.textAlign = "left";
  ctx.fillText("‹", 40, 225);
  const initial = (chat.name ?? "?").trim()[0]?.toUpperCase() ?? "?";
  ctx.beginPath();
  ctx.arc(W / 2, 200, 55, 0, Math.PI * 2);
  ctx.fillStyle = chat.color ?? "#9aa3ae";
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.font = `600 54px ${UI}`;
  ctx.textAlign = "center";
  ctx.fillText(initial, W / 2, 202);
  ctx.fillStyle = "#000";
  ctx.font = `500 38px ${UI}`;
  ctx.fillText(chat.name ?? "", W / 2, 300);
  // Bubbles, top down.
  let y = 450;
  ctx.font = `400 46px ${UI}`;
  ctx.fillStyle = "#8e8e93";
  ctx.font = `500 32px ${UI}`;
  ctx.fillText("Today", W / 2, y);
  y += 60;
  for (const m of chat.messages ?? []) {
    ctx.font = `400 56px ${UI}`;
    const lines = wrap(ctx, m.text, 700);
    const lw = Math.max(...lines.map((l) => ctx.measureText(l).width));
    const bw = lw + 80;
    const bh = lines.length * 70 + 44;
    const x = m.me ? W - 50 - bw : 50;
    rounded(ctx, x, y, bw, bh, 44, m.me ? "#0a84ff" : "#e9e9eb");
    ctx.fillStyle = m.me ? "#fff" : "#000";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    lines.forEach((l, i) => ctx.fillText(l, x + 40, y + 22 + 35 + i * 70));
    y += bh + 26;
  }
  // The typing bar at the bottom.
  rounded(ctx, 130, H - 170, W - 190, 90, 45, "#fff");
  ctx.strokeStyle = "#d1d1d6";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(130, H - 170, W - 190, 90, 45);
  ctx.stroke();
  ctx.fillStyle = "#c7c7cc";
  ctx.font = `400 40px ${UI}`;
  ctx.textAlign = "left";
  ctx.fillText("Message", 170, H - 125);
  return y;
}

/** A phone notification banner: { from, text, at }. */
function drawNotify(ctx, n) {
  const x = 50;
  const w = W - 100;
  ctx.font = `400 42px ${UI}`;
  const lines = wrap(ctx, n.text, w - 200);
  const h = 130 + lines.length * 54;
  const y = H * (n.at ?? 0.12);
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.3)";
  ctx.shadowBlur = 30;
  rounded(ctx, x, y, w, h, 46, "rgba(245,245,245,0.94)");
  ctx.restore();
  rounded(ctx, x + 35, y + 40, 100, 100, 24, n.color ?? "#34c759");
  ctx.fillStyle = "#fff";
  ctx.font = `600 52px ${UI}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText((n.from ?? "?").trim()[0]?.toUpperCase() ?? "?", x + 85, y + 92);
  ctx.textAlign = "left";
  ctx.fillStyle = "#000";
  ctx.font = `600 42px ${UI}`;
  ctx.fillText(n.from ?? "", x + 165, y + 70);
  ctx.textAlign = "right";
  ctx.fillStyle = "#8e8e93";
  ctx.font = `400 34px ${UI}`;
  ctx.fillText(n.time ?? "now", x + w - 40, y + 70);
  ctx.textAlign = "left";
  ctx.fillStyle = "#1c1c1e";
  ctx.font = `400 42px ${UI}`;
  lines.forEach((l, i) => ctx.fillText(l, x + 165, y + 125 + i * 54));
}

/** A comment sheet over the lower part of the slide: { count, at, items: [{ name, text, likes, color, reply }] }.
    Generic look (no app branding): the "two people in the comments" hook. */
function drawComments(ctx, cm) {
  const top = H * (cm.at ?? 0.42);
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.35)";
  ctx.shadowBlur = 40;
  ctx.beginPath();
  ctx.roundRect(0, top, W, H - top + 40, [36, 36, 0, 0]);
  ctx.fillStyle = "#fff";
  ctx.fill();
  ctx.restore();
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#161823";
  ctx.font = `600 36px ${UI}`;
  ctx.textAlign = "center";
  ctx.fillText(`${cm.count ?? "1,284"} comments`, W / 2, top + 62);
  ctx.font = `400 44px ${UI}`;
  ctx.textAlign = "right";
  ctx.fillText("✕", W - 50, top + 62);
  let y = top + 150;
  for (const c of cm.items ?? []) {
    const x0 = c.reply ? 170 : 50;
    const r = c.reply ? 34 : 46;
    ctx.beginPath();
    ctx.arc(x0 + r, y + r - 6, r, 0, Math.PI * 2);
    ctx.fillStyle = c.color ?? "#c8b8a6";
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = `600 ${Math.round(r * 0.95)}px ${UI}`;
    ctx.textAlign = "center";
    ctx.fillText((c.name ?? "?").replace(/^@/, "").trim()[0]?.toUpperCase() ?? "?", x0 + r, y + r - 4);
    const tx = x0 + r * 2 + 26;
    ctx.textAlign = "left";
    ctx.fillStyle = "#8a8b91";
    ctx.font = `500 32px ${UI}`;
    ctx.fillText(c.name ?? "", tx, y + 6);
    ctx.fillStyle = "#161823";
    ctx.font = `400 42px ${UI}`;
    const lines = wrap(ctx, c.text ?? "", W - tx - 150);
    lines.forEach((l, i) => ctx.fillText(l, tx, y + 62 + i * 54));
    const below = y + 62 + lines.length * 54;
    ctx.fillStyle = "#8a8b91";
    ctx.font = `500 30px ${UI}`;
    ctx.fillText(`${c.ago ?? "2h"}    Reply`, tx, below + 4);
    ctx.textAlign = "center";
    ctx.font = `400 40px ${UI}`;
    ctx.fillText("♡", W - 70, y + 40);
    ctx.font = `500 28px ${UI}`;
    ctx.fillText(String(c.likes ?? ""), W - 70, y + 84);
    y = below + 80;
    if (y > H - 120) break;
  }
}

/** A phone web search with a short answer: { query, answer, time }. **words** in the answer sit on a red pill. */
function drawSearch(ctx, sr) {
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#000";
  ctx.font = `600 40px ${UI}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(sr.time ?? "10:35", 70, 70);
  ctx.textAlign = "right";
  ctx.fillText("●●● ▮", W - 60, 70);
  // The search bar.
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.18)";
  ctx.shadowBlur = 18;
  rounded(ctx, 50, 170, W - 100, 120, 60, "#fff");
  ctx.restore();
  ctx.strokeStyle = "#dfe1e5";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(50, 170, W - 100, 120, 60);
  ctx.stroke();
  ctx.fillStyle = "#5f6368";
  ctx.font = `400 46px ${UI}`;
  ctx.textAlign = "left";
  ctx.fillText("⌕", 90, 232);
  ctx.fillStyle = "#202124";
  ctx.font = `400 44px ${UI}`;
  ctx.fillText(sr.query ?? "", 160, 232);
  // Tabs.
  ctx.font = `500 34px ${UI}`;
  ["All", "Images", "News", "Shopping", "Videos"].forEach((t, i) => {
    ctx.fillStyle = i === 0 ? "#1a73e8" : "#5f6368";
    ctx.fillText(t, 70 + i * 190, 370);
  });
  ctx.fillStyle = "#1a73e8";
  ctx.fillRect(60, 400, 70, 5);
  ctx.fillStyle = "#ebebeb";
  ctx.fillRect(0, 404, W, 2);
  // The answer box.
  rounded(ctx, 40, 450, W - 80, 640, 34, "#f1f4f9");
  ctx.fillStyle = "#1f1f1f";
  ctx.font = `600 36px ${UI}`;
  ctx.fillText("✦ Quick answer", 80, 520);
  // Words, with **marked** runs on a red pill.
  const parts = String(sr.answer ?? "").split(/(\*\*[^*]+\*\*)/).filter(Boolean);
  const size = 52;
  const lh = 78;
  const maxX = W - 90;
  let x = 80;
  let y = 610;
  for (const part of parts) {
    const marked = part.startsWith("**");
    const words = (marked ? [part.slice(2, -2)] : part.split(/(\s+)/)).filter((w) => w !== "");
    for (const w of words) {
      ctx.font = `${marked ? 700 : 400} ${size}px ${UI}`;
      const ww = ctx.measureText(w).width + (marked ? 24 : 0);
      if (x + ww > maxX && w.trim()) {
        x = 80;
        y += lh;
      }
      if (!w.trim() && x === 80) continue;
      if (marked) {
        rounded(ctx, x, y - size * 0.62, ww, size * 1.24, 10, "#d93025");
        ctx.fillStyle = "#fff";
        ctx.fillText(w, x + 12, y);
      } else {
        ctx.fillStyle = "#1f1f1f";
        ctx.fillText(w, x, y);
      }
      x += ww;
    }
  }
  ctx.fillStyle = "#9aa0a6";
  ctx.font = `400 32px ${UI}`;
  ctx.fillText("Show more  ⌄", 80, Math.min(1060, y + 110));
}

/** Returns the slide as a JPEG data URL. */
window.drawSlide = async function drawSlide(spec, seed) {
  W = spec.width ?? 1080;
  H = spec.height ?? 1920;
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

  if (spec.split) {
    // Two halves, top and bottom, split by a white line: the "boring gift" (often a flat grey panel with a big emoji
    // drawn as text) against our product.
    for (const [i, half] of spec.split.entries()) {
      const top = i * (H / 2);
      const hh = H / 2;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, top, W, hh);
      ctx.clip();
      const im = half.bg ? await load(half.bg) : null;
      if (!im) {
        ctx.fillStyle = half.color ?? "#77787b";
        ctx.fillRect(0, top, W, hh);
      } else {
        const sb = Math.max(W / im.width, hh / im.height) * 1.15;
        ctx.filter = "blur(40px) brightness(0.55)";
        ctx.drawImage(im, (W - im.width * sb) / 2, top + (hh - im.height * sb) / 2, im.width * sb, im.height * sb);
        ctx.filter = "none";
        // A little below the middle of its half, leaving room for a label above it.
        const s = Math.min((W * 0.8) / im.width, (hh * 0.74) / im.height) * zoom;
        const w = im.width * s;
        const h = im.height * s;
        const y = top + hh * 0.56 - h / 2;
        ctx.shadowColor = "rgba(0,0,0,0.4)";
        ctx.shadowBlur = 40;
        ctx.beginPath();
        ctx.roundRect((W - w) / 2, y, w, h, 28);
        ctx.clip();
        ctx.drawImage(im, (W - w) / 2, y, w, h);
      }
      ctx.restore();
    }
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, H / 2 - 5, W, 10);
  } else if (img && spec.fit === "contain") {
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
  if (spec.chat) drawChat(ctx, spec.chat);
  if (spec.notify) drawNotify(ctx, spec.notify);
  if (spec.comments) drawComments(ctx, spec.comments);
  if (spec.search) drawSearch(ctx, spec.search);

  for (const t of spec.texts ?? []) {
    let y;
    if (typeof t.at === "number") y = H * t.at;
    else if (t.at === "price" && spot) y = Math.max(220, Math.min(spot.y - 520, H * 0.36));
    else y = area.height < H * 0.9 ? area.top + area.height * 0.62 : H * 0.45;
    caption(ctx, t.text, y, t.size ?? 66, t);
  }
  return c.toDataURL("image/jpeg", 0.9);
};

window.loadFont = async function loadFont(src) {
  const face = new FontFace(FONT, `url(${src})`, { weight: "300 900" });
  await face.load();
  document.fonts.add(face);
  return document.fonts.check(`700 60px "${FONT}"`);
};
