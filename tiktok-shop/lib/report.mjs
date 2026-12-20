/* The weekly report: how the account's posts did, by product and by format,
   from the latest posts read off TikTok, matched back to the sets they came
   from by caption (or the product's hashtags). Plain text and HTML, for the
   email. */

import { k, median, postsFor } from "./analyse.mjs";

/** A set's format, as the report groups it. */
export function formatOf(set) {
  if (!set) return "unknown";
  if ((set.format ?? "meme") === "meme") return "meme";
  const slides = set.slides ?? [];
  if (slides.some((s) => s.split)) return "mine's better";
  if (slides.some((s) => s.chat)) return "text chat";
  if (slides.some((s) => s.notify)) return "notification";
  return "list / hook";
}

const norm = (t) => String(t ?? "").replace(/\s+/g, " ").trim().toLowerCase();
const captionOf = (set) => norm([set.caption?.trim(), (set.hashtags ?? []).map((h) => `#${h}`).join(" ")].filter(Boolean).join(" "));

/** Each post with the product and set it came from. */
export function matchPosts(posts, products) {
  const byCaption = new Map();
  for (const p of products) for (const s of p.sets ?? []) byCaption.set(captionOf(s), { product: p, set: s });
  return posts.map((post) => {
    const hit = byCaption.get(norm(post.caption));
    if (hit) return { post, ...hit };
    const product = products.find((p) => postsFor(p, [post]).length);
    return { post, product, set: null };
  });
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

const nameOf = (p) => [p.brand, p.name].filter(Boolean).join(" ");

export function buildReport({ handle, posts, products, days = 7, daily = null }) {
  const since = Date.now() - days * 864e5;
  const recent = posts.filter((p) => Date.parse(p.postedAt) >= since);
  const rows = matchPosts(recent, products);
  const ours = rows.filter((r) => r.product);
  const views = recent.reduce((t, p) => t + p.views, 0);

  const group = (keyOf) => {
    const m = new Map();
    for (const r of ours) {
      const key = keyOf(r);
      m.set(key, [...(m.get(key) ?? []), r.post]);
    }
    return [...m.entries()]
      .map(([key, list]) => ({ key, n: list.length, views: list.reduce((t, p) => t + p.views, 0), best: Math.max(...list.map((p) => p.views)), median: median(list.map((p) => p.views)), likes: list.reduce((t, p) => t + p.likes, 0) }))
      .sort((a, b) => b.best - a.best);
  };
  const byProduct = group((r) => nameOf(r.product));
  const byFormat = group((r) => formatOf(r.set));
  const top = [...ours].sort((a, b) => b.post.views - a.post.views).slice(0, 5);
  const bottom = [...ours].sort((a, b) => a.post.views - b.post.views).slice(0, 3);

  // Posts per day against the target, from TikTok's own list ({ target, rows: [{ day, n, when }] }).
  const dayName = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  const daysOf = (daily?.rows ?? []).map((x) => ({ ...x, label: `${dayName(x.day)}${x.when ? ` (${x.when})` : ""}`, short: x.n < daily.target }));
  const missed = daysOf.filter((x) => x.short && !x.when);

  const advice = [];
  for (const g of byProduct) {
    if (g.best >= 10_000) advice.push(`${g.key}: breaking out (best ${k(g.best)}) - write 10 more and keep it daily.`);
    else if (g.best >= 2_000) advice.push(`${g.key}: promising (best ${k(g.best)}) - keep it, try new hooks.`);
    else if (g.n >= 12) advice.push(`${g.key}: ${g.n} posts and nothing over 2k - drop it for a new product.`);
  }
  const bestFormat = [...byFormat].sort((a, b) => b.median - a.median)[0];
  if (bestFormat && byFormat.length > 1) advice.push(`Best format by typical views: ${bestFormat.key} (usually ${k(bestFormat.median)}) - lean into it.`);
  if (!advice.length) advice.push("Too early to call - keep posting and compare again next week.");

  const subject = `${missed.length ? `${missed.length} short day${missed.length > 1 ? "s" : ""} - ` : ""}TikTok Shop weekly: ${ours.length} posts, ${k(views)} views${top[0] ? `, best ${k(top[0].post.views)}` : ""}`;
  const line = (g) => `${g.key}: ${g.n} posts, ${k(g.views)} views, best ${k(g.best)}, usually ${k(g.median)}`;
  const text = [
    `@${handle}, last ${days} days`,
    `${recent.length} posts (${ours.length} from the tool), ${k(views)} views.`,
    ...(daysOf.length ? ["", `POSTS A DAY (target ${daily.target})`, ...daysOf.map((x) => `${x.label}: ${x.n}${x.short ? "  <- SHORT" : ""}`)] : []),
    "",
    "BY PRODUCT",
    ...byProduct.map(line),
    "",
    "BY FORMAT",
    ...byFormat.map(line),
    "",
    "TOP POSTS",
    ...top.map((r) => `${k(r.post.views)} - ${nameOf(r.product)} (${formatOf(r.set)}) ${r.post.url}`),
    "",
    "WHAT I'D DO",
    ...advice.map((a) => `- ${a}`),
    "",
    "Open Claude and say \"Monday review\" to go through it and plan the week.",
  ].join("\n");

  const table = (title, list) =>
    `<h3 style="margin:24px 0 8px">${title}</h3><table style="border-collapse:collapse;width:100%;font-size:14px">` +
    `<tr style="text-align:left;color:#666"><th>${title === "By format" ? "Format" : "Product"}</th><th>Posts</th><th>Views</th><th>Best</th><th>Usually</th></tr>` +
    list.map((g) => `<tr style="border-top:1px solid #eee"><td style="padding:6px 0">${esc(g.key)}</td><td>${g.n}</td><td>${k(g.views)}</td><td><b>${k(g.best)}</b></td><td>${k(g.median)}</td></tr>`).join("") +
    `</table>`;
  const html = `<div style="font-family:-apple-system,Helvetica,Arial,sans-serif;max-width:640px;color:#111">
<h2 style="margin:0">TikTok Shop weekly</h2>
<p style="color:#555;margin:4px 0 16px">@${esc(handle)}, last ${days} days: <b>${recent.length} posts</b> (${ours.length} from the tool), <b>${k(views)} views</b></p>
${
  daysOf.length
    ? `<h3 style="margin:24px 0 8px">Posts a day (target ${daily.target})</h3><table style="border-collapse:collapse;font-size:14px">` +
      daysOf.map((x) => `<tr style="border-top:1px solid #eee"><td style="padding:6px 24px 6px 0">${esc(x.label)}</td><td${x.short ? ' style="color:#c00"' : ""}><b>${x.n}</b>${x.short ? " - short" : ""}</td></tr>`).join("") +
      `</table>`
    : ""
}
${table("By product", byProduct)}
${table("By format", byFormat)}
<h3 style="margin:24px 0 8px">Top posts</h3><ol style="padding-left:20px">${top.map((r) => `<li><a href="${esc(r.post.url)}">${k(r.post.views)} views</a> - ${esc(nameOf(r.product))} (${esc(formatOf(r.set))})</li>`).join("")}</ol>
<h3 style="margin:24px 0 8px">Weakest</h3><ul style="padding-left:20px">${bottom.map((r) => `<li><a href="${esc(r.post.url)}">${k(r.post.views)} views</a> - ${esc(nameOf(r.product))} (${esc(formatOf(r.set))})</li>`).join("")}</ul>
<h3 style="margin:24px 0 8px">What I'd do</h3><ul style="padding-left:20px">${advice.map((a) => `<li>${esc(a)}</li>`).join("")}</ul>
<p style="margin-top:24px;padding:12px;background:#f4f4f5;border-radius:8px">Open Claude and say <b>"Monday review"</b> to go through it and plan the week.</p>
</div>`;
  return { subject, text, html };
}
