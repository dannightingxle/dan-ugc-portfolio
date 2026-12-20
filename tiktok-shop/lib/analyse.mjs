/* Making sense of what Apify returns: finder rows, posts grouped by product,
   what to do with each product, and template slide words. */

import { newId } from "./store.mjs";

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const str = (v) => (typeof v === "string" ? v : "");
export const cleanTag = (t) => String(t).trim().replace(/^#/, "").toLowerCase().replace(/[^\p{L}\p{N}_]/gu, "");
export const k = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}m` : n >= 1e3 ? `${Math.round(n / 100) / 10}k` : String(Math.round(n)));

// ---------------------------------------------------------------- the finder

export const foundRow = (i) => ({
  productId: str(i.productId),
  title: str(i.title),
  url: str(i.url),
  rank: num(i.rank),
  revenue: num(i.revenue),
  videoRevenue: num(i.videoRevenue),
  units: num(i.unitsSold),
  price: num(i.avgSellingPrice),
  growth: num(i.revenueGrowthPercent),
  commission: num(i.commissionRatePercent),
  source: str(i.sourceInput) || str(i.source),
  /** What affiliates shared: video sales x commission. */
  paidToCreators: (num(i.videoRevenue) * num(i.commissionRatePercent)) / 100,
});

/** A product from a finder row, the title tidied into brand and name. */
export function productFromFound(f) {
  const bracket = /^\s*[[【(]([^\]】)]+)[\]】)]/.exec(f.title)?.[1] ?? "";
  const clean = f.title.replace(/^\s*[[【(][^\]】)]*[\]】)]\s*/, "").replace(/\s+/g, " ").trim();
  const by = /\bby ([A-Z][\w.&'-]+)/.exec(clean)?.[1];
  const first = clean.split(" ").find((w) => !/^(the|new|a|an|official|genuine|uk)$/i.test(w)) ?? "";
  const brand = (/official/i.test(bracket) ? bracket.replace(/official.*$/i, "").trim() : "") || by || first;
  const esc = brand.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const name = clean.replace(new RegExp(`^(the\\s+)?${esc}\\s*`, "i"), "").split(/[|,]| - /)[0].trim().slice(0, 80);
  return {
    id: cleanTag(`${brand}-${name}`.replace(/\s+/g, "-")).replace(/_/g, "-").slice(0, 40) || newId(),
    brand,
    name,
    url: f.url,
    price: "",
    wasPrice: "",
    forWho: "him",
    hashtags: [cleanTag(brand)].filter(Boolean),
    commission: f.commission || null,
    status: "testing",
    notes: `Finder: ~$${k(f.videoRevenue)} video sales, ${k(f.units)} sold, ${f.growth >= 0 ? "+" : ""}${Math.round(f.growth)}% (${f.source || "top list"}).`,
    screenshot: null,
    priceSpot: null,
    priceBar: null,
    photos: [],
    sets: [],
  };
}

// ---------------------------------------------------------------- posts

export function toPost(i) {
  const author = i.authorMeta ?? {};
  const tags = Array.isArray(i.hashtags) && i.hashtags.length ? i.hashtags.map((t) => cleanTag(str(t.name))) : [...str(i.text).matchAll(/#([\p{L}\p{N}_]+)/gu)].map((m) => cleanTag(m[1]));
  return {
    handle: (str(author.name) || str(i.input)).toLowerCase(),
    url: str(i.webVideoUrl),
    views: num(i.playCount),
    likes: num(i.diggCount),
    saves: num(i.collectCount),
    postedAt: str(i.createTimeISO),
    caption: str(i.text),
    tags: tags.filter(Boolean),
    slideshow: i.isSlideshow === true,
    shopLink: i.hasTikTokShopProduct === true,
    ad: i.isAd === true,
    slides: (i.slideshowImageLinks ?? []).map((x) => str(x.downloadLink) || str(x.tiktokLink)).filter(Boolean),
    sound: str(i.musicMeta?.musicName),
  };
}

const GENERIC = new Set(
  "fyp foryou foryoupage viral trending trend tiktokshop tiktokmademebuyit tiktokmademebuylt tiktokmadebuyit blackfriday blackfriday2026 blackfridaysale cybermonday christmas xmas christmasgift christmasgifts christmasgiftideas christmasgiftsforhim christmasgiftsforher giftideas giftidea gifts gift giftsforhim giftsforher deal deals dealdrops sale summersale flashsale tiktokshopfinds tiktokshopuk spotlight uk musthave carousel photomode fy discoveryourgift christmaslist foryoudays brandday secretsanta".split(
    " ",
  ),
);
export const productTags = (tags) => [...new Set(tags.map(cleanTag).filter((t) => t && !GENERIC.has(t)))];

export const median = (xs) => {
  if (!xs.length) return 0;
  const a = [...xs].sort((p, q) => p - q);
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
};

/** Shop posts grouped by the product they're for (their non-generic hashtags), best first. */
export function groupByProduct(posts) {
  const usual = new Map([...new Set(posts.map((p) => p.handle))].map((h) => [h, median(posts.filter((p) => p.handle === h).map((p) => p.views))]));
  const groups = new Map();
  for (const p of posts) {
    const tags = productTags(p.tags);
    // The product hashtags together name the product ("fleece trespass"); order varies post to post.
    const key = tags.length ? [...tags].sort().join(" ") : "(no hashtags)";
    groups.set(key, [...(groups.get(key) ?? []), p]);
  }
  return [...groups.entries()]
    .map(([key, list]) => {
      const sorted = [...list].sort((a, b) => b.views - a.views);
      return {
        key,
        tags: [...new Set(list.flatMap((p) => productTags(p.tags)))].slice(0, 6),
        posts: sorted,
        best: sorted[0],
        median: median(list.map((p) => p.views)),
        total: list.reduce((t, p) => t + p.views, 0),
        hits: list.filter((p) => p.views >= Math.max(5 * (usual.get(p.handle) || 1), 5000)).length,
      };
    })
    .sort((a, b) => b.best.views - a.best.views);
}

/** Your posts for a product: those carrying all of its hashtags. */
export const postsFor = (product, posts) => {
  const want = (product.hashtags ?? []).map(cleanTag).filter(Boolean);
  return want.length ? posts.filter((p) => want.every((t) => p.tags.includes(t))) : [];
};

/** What to do next with a product, from how its posts went. */
export function verdict(posts) {
  if (!posts.length) return "not posted yet";
  const best = Math.max(...posts.map((p) => p.views));
  if (best >= 10_000) return `BREAKING OUT (best ${k(best)}) - make 10 more variations`;
  if (best >= 2_000) return `promising (best ${k(best)}) - make 5 more with new memes/sounds`;
  if (posts.length >= 12) return `12+ posts, best ${k(best)} - DROP`;
  return `${posts.length} posted, best ${k(best)} - keep going to 12`;
}

export function accountSummary(posts) {
  const times = posts.map((p) => Date.parse(p.postedAt)).filter(Boolean);
  const days = times.length > 1 ? Math.max(1, (Math.max(...times) - Math.min(...times)) / 864e5) : 1;
  const med = median(posts.map((p) => p.views));
  return {
    posts: posts.length,
    perDay: posts.length / days,
    shopSlideshows: posts.filter((p) => p.slideshow && p.shopLink).length,
    ads: posts.filter((p) => p.ad).length,
    median: med,
    breakouts: posts.filter((p) => p.views >= Math.max(5 * med, 5000)).length,
  };
}

const ORIGINAL = /^(original sound|som original|son original|originalton|suono originale|sonido original|оригинальный звук|nhạc nền|suara asli|původní zvuk|origineel geluid|oryginalny dźwięk|izvorni zvuk|الصوت الأصلي)/i;
export function topSounds(posts) {
  const m = new Map();
  for (const p of posts) {
    if (!p.sound || ORIGINAL.test(p.sound)) continue;
    const x = m.get(p.sound) ?? { uses: 0, best: 0 };
    m.set(p.sound, { uses: x.uses + 1, best: Math.max(x.best, p.views) });
  }
  return [...m.entries()].map(([name, x]) => ({ name, ...x })).sort((a, b) => b.best - a.best);
}

// ---------------------------------------------------------------- template words

const pick = (xs, i) => xs[i % xs.length];

/** Meme-format sets from templates: a quick batch without writing each one. Every claim stays true. */
export function templateSets(p, count, { evergreen = false } = {}) {
  const brand = p.brand || p.name.split(" ")[0] || "this";
  const thing = (p.name || "one").split(/[|,(-]/)[0].trim().toLowerCase();
  const who = p.forWho || "him";
  const he = who === "him" ? "He'll" : who === "her" ? "She'll" : "They'll";
  const memes = [
    `Me after finally getting the ${brand} ${thing}`,
    `Me when I realised the ${brand} ${thing} is on TikTok Shop`,
    `Me pretending I didn't just buy another ${brand} ${thing}`,
    `Me telling everyone about the ${brand} ${thing}`,
    `POV: you finally found the ${brand} ${thing}`,
    `Me pretending I bought the ${brand} ${thing} as a gift`,
    `Me checking my ${brand} ${thing} is still in the cupboard`,
  ];
  // No prices or sale claims: they go out of date (see priceOnSlides in config.json).
  const deals = [`Had to share this one 😭`, `Never going back 😭`, `Best thing I've bought this year`, `Everyone's asking where it's from 😭`, `Link's below, you're welcome`];
  // evergreen: no mention of Christmas, so it's right on any day of the year.
  const gifts = evergreen ? [`Perfect gift for ${who} 🎁`, `${he} love this 🎁`, `Gift sorted 🎁`] : [`Perfect gift for ${who} 🎁`, `Christmas present sorted 🎁`, `Also makes a great Christmas gift 🎁`, `${he} love this 🎁`];
  const moments = evergreen ? ["giftideas", "tiktokshop"] : ["blackfriday", "christmasgift", "giftideas"];
  const ctas = [`get yours here 👇👇`, `link below 👇👇`, `link here 👇👇`, `get yours here 👇`];
  const tags = p.hashtags?.length ? p.hashtags.slice(0, 2) : [cleanTag(brand)];
  return Array.from({ length: count }, (_, i) => ({
    id: newId(),
    format: "meme",
    meme: pick(memes, i),
    deal: pick(deals, i + Math.floor(i / memes.length)),
    gift: pick(gifts, i),
    cta: pick(ctas, i + 1),
    caption: i % 3 === 0 ? pick([`${he} love it`, "Had to share", "Gift sorted"], i) : "",
    hashtags: [...tags, pick(moments, i)],
    source: "template",
    rendered: null,
    posted: null,
  }));
}
