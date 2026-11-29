import { z } from "zod";

/* TikTok Shop slideshows (a staged feature): the products you're pushing, the
   3-slide sets made for them, the product finder (UK best-sellers by video
   revenue, with commission), the slideshow accounts you watch, and how your
   own slideshows are doing, grouped by product. Safe to import anywhere. */

export const SHOP_ID = "tiktok-shop";

export const PRODUCT_STATUSES = ["testing", "winner", "dropped"] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];
export const STATUS_LABEL: Record<ProductStatus, string> = { testing: "Testing", winner: "Winner - make more", dropped: "Dropped" };

export const TONES = ["safe", "spicy"] as const;
export type Tone = (typeof TONES)[number];

/** One 3-slide set's words: slide 1 is the reaction meme, slide 2 the shop screenshot, slide 3 the product shot. */
export const SlideCopy = z.object({
  meme: z.string().describe("Slide 1, over the reaction image: the FOMO line, e.g. 'Me after missing the Azzaro sale and now it's gone…'"),
  deal: z.string().describe("Slide 2, over the shop screenshot: the price reaction, e.g. 'This is the lowest it's been all year 😭'"),
  gift: z.string().describe("Slide 3, top: who it's for, e.g. 'Perfect gift for him 🎁'"),
  cta: z.string().describe("Slide 3, lower: where to buy, e.g. 'on sale here 👇👇'"),
  caption: z.string().describe("A short caption: at most a few words, or empty"),
  hashtags: z.array(z.string()).describe("2-3 hashtags without #: brand, product type, then the moment (blackfriday, christmas, giftideas)"),
  memeIdea: z.string().describe("The kind of reaction image that fits slide 1, in a few words"),
  memeId: z.string().describe("The id of the meme from Dan's library that fits best, or empty"),
});
export type SlideCopy = z.infer<typeof SlideCopy>;
export type CopySet = SlideCopy & { id: string; usedAt: string | null };

export const CopyResult = z.object({ sets: z.array(SlideCopy) });

export type Product = {
  id: string;
  name: string;
  brand: string;
  /** The TikTok Shop link. */
  url: string;
  /** As shown on the shop, e.g. "£6.79" and "£35.00". */
  price: string;
  wasPrice: string;
  /** Who it's a gift for: "him", "her", "kids", "gamers"… */
  forWho: string;
  /** The hashtags you post it with, without #: brand first. Used to match your posts to it. */
  hashtags: string[];
  /** Commission %, if known. */
  commission: number | null;
  notes: string;
  status: ProductStatus;
  /** Storage paths: the shop screenshot (slide 2) and the product/lifestyle shots (slide 3). */
  screenshot: string;
  photos: string[];
  /** Where on the screenshot the price is (0-1 of width/height), for the red circle and arrow. */
  priceSpot: { x: number; y: number } | null;
  copy: CopySet[];
  addedAt: string;
  /** From the finder: its numbers when it was added. */
  found: Found | null;
};

export type Meme = { id: string; path: string; label: string; addedAt: string };

/** A product from the finder (TikTok Shop UK, revenue in US dollars). */
export type Found = {
  productId: string;
  title: string;
  url: string;
  rank: number;
  revenue: number;
  videoRevenue: number;
  liveRevenue: number;
  units: number;
  price: number;
  growth: number;
  commission: number;
  launchDate: string;
  source: string;
};

/** A slideshow from a watched account or your own. */
export type ShopPost = {
  handle: string;
  url: string;
  views: number;
  likes: number;
  shares: number;
  saves: number;
  comments: number;
  postedAt: string;
  caption: string;
  tags: string[];
  slideshow: boolean;
  shopLink: boolean;
  slides: string[];
  sound: string;
};

export type ShopData = {
  products: Product[];
  memes: Meme[];
  settings: {
    /** Your TikTok Shop affiliate account, for the results. */
    handle: string;
    /** Slideshow accounts to learn from. */
    watch: string[];
    /** What the finder searches for (product words, 1-2 each); empty = the overall top list. */
    keywords: string[];
    period: "last7Day" | "last30Day" | "lastDay";
    sortBy: "videoRevenue" | "revenue" | "revenueGrowth" | "commissionRate" | "unitsSold";
    tone: Tone;
    /** Who you sell to, for the words Claude writes. */
    audience: string;
    /** Posts a day to aim for. */
    perDay: number;
  };
  find: { at: string; rows: Found[]; problems: string[]; cost: string } | null;
  watched: { at: string; posts: ShopPost[]; problems: string[] } | null;
  mine: { at: string; posts: ShopPost[]; problems: string[] } | null;
  /** Finder rows you've turned down, by productId, so they don't come back to the top. */
  skipped: string[];
};

export const DEFAULT_SETTINGS: ShopData["settings"] = {
  handle: "",
  watch: ["lztzy", "samcomebackshop"],
  keywords: [],
  period: "last7Day",
  sortBy: "videoRevenue",
  tone: "safe",
  audience: "UK men, dads and people buying gifts for them",
  perDay: 20,
};

const arr = <T>(v: unknown, each: (x: unknown) => T | null): T[] => (Array.isArray(v) ? v.map(each).filter((x): x is T => x !== null) : []);
const s = (v: unknown, max = 2_000) => (typeof v === "string" ? v.slice(0, max) : "");
const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

function readFound(v: unknown): Found | null {
  const o = obj(v);
  if (!o || !s(o.title)) return null;
  return {
    productId: s(o.productId, 60),
    title: s(o.title, 500),
    url: s(o.url, 1_000),
    rank: n(o.rank),
    revenue: n(o.revenue),
    videoRevenue: n(o.videoRevenue),
    liveRevenue: n(o.liveRevenue),
    units: n(o.units),
    price: n(o.price),
    growth: n(o.growth),
    commission: n(o.commission),
    launchDate: s(o.launchDate, 40),
    source: s(o.source, 200),
  };
}

function readCopy(v: unknown): CopySet | null {
  const o = obj(v);
  if (!o) return null;
  return {
    id: s(o.id, 40) || Math.random().toString(36).slice(2, 10),
    meme: s(o.meme, 300),
    deal: s(o.deal, 300),
    gift: s(o.gift, 300),
    cta: s(o.cta, 300),
    caption: s(o.caption, 300),
    hashtags: arr(o.hashtags, (h) => (typeof h === "string" && h.trim() ? cleanTag(h) : null)).slice(0, 5),
    memeIdea: s(o.memeIdea, 300),
    memeId: s(o.memeId, 40),
    usedAt: s(o.usedAt, 40) || null,
  };
}

export function readPost(v: unknown): ShopPost | null {
  const o = obj(v);
  if (!o || !s(o.url)) return null;
  return {
    handle: s(o.handle, 100),
    url: s(o.url, 1_000),
    views: n(o.views),
    likes: n(o.likes),
    shares: n(o.shares),
    saves: n(o.saves),
    comments: n(o.comments),
    postedAt: s(o.postedAt, 40),
    caption: s(o.caption, 600),
    tags: arr(o.tags, (t) => (typeof t === "string" ? t : null)).slice(0, 20),
    slideshow: o.slideshow === true,
    shopLink: o.shopLink === true,
    slides: arr(o.slides, (t) => (typeof t === "string" ? t : null)).slice(0, 12),
    sound: s(o.sound, 200),
  };
}

function readProduct(v: unknown): Product | null {
  const o = obj(v);
  if (!o || !s(o.id)) return null;
  const spot = obj(o.priceSpot);
  return {
    id: s(o.id, 40),
    name: s(o.name, 300),
    brand: s(o.brand, 120),
    url: s(o.url, 1_000),
    price: s(o.price, 40),
    wasPrice: s(o.wasPrice, 40),
    forWho: s(o.forWho, 80),
    hashtags: arr(o.hashtags, (h) => (typeof h === "string" && h.trim() ? cleanTag(h) : null)).slice(0, 6),
    commission: typeof o.commission === "number" ? o.commission : null,
    notes: s(o.notes, 5_000),
    status: (PRODUCT_STATUSES as readonly string[]).includes(s(o.status)) ? (o.status as ProductStatus) : "testing",
    screenshot: s(o.screenshot, 300),
    photos: arr(o.photos, (p) => (typeof p === "string" && p ? p.slice(0, 300) : null)).slice(0, 12),
    priceSpot: spot ? { x: Math.min(1, Math.max(0, n(spot.x))), y: Math.min(1, Math.max(0, n(spot.y))) } : null,
    copy: arr(o.copy, readCopy).slice(0, 200),
    addedAt: s(o.addedAt, 40),
    found: readFound(o.found),
  };
}

export function readShop(v: unknown): ShopData {
  const o = obj(v) ?? {};
  const st = obj(o.settings) ?? {};
  const list = (x: unknown, max: number) => arr(x, (t) => (typeof t === "string" && t.trim() ? t.trim().slice(0, 100) : null)).slice(0, max);
  const posts = (x: unknown) => {
    const b = obj(x);
    return b ? { at: s(b.at, 40), posts: arr(b.posts, readPost), problems: list(b.problems, 20) } : null;
  };
  const find = obj(o.find);
  return {
    products: arr(o.products, readProduct),
    memes: arr(o.memes, (m) => {
      const x = obj(m);
      return x && s(x.path) ? { id: s(x.id, 40), path: s(x.path, 300), label: s(x.label, 200), addedAt: s(x.addedAt, 40) } : null;
    }),
    settings: {
      handle: cleanHandle(s(st.handle, 100)),
      watch: Array.isArray(st.watch) ? list(st.watch, 20).map(cleanHandle).filter(Boolean) : DEFAULT_SETTINGS.watch,
      keywords: list(st.keywords, 20),
      period: (["last7Day", "last30Day", "lastDay"] as const).find((p) => p === st.period) ?? DEFAULT_SETTINGS.period,
      sortBy: (["videoRevenue", "revenue", "revenueGrowth", "commissionRate", "unitsSold"] as const).find((p) => p === st.sortBy) ?? DEFAULT_SETTINGS.sortBy,
      tone: (TONES as readonly string[]).includes(s(st.tone)) ? (st.tone as Tone) : DEFAULT_SETTINGS.tone,
      audience: typeof st.audience === "string" ? s(st.audience, 300) : DEFAULT_SETTINGS.audience,
      perDay: n(st.perDay) > 0 ? Math.min(100, Math.round(n(st.perDay))) : DEFAULT_SETTINGS.perDay,
    },
    find: find ? { at: s(find.at, 40), rows: arr(find.rows, readFound), problems: list(find.problems, 20), cost: s(find.cost, 200) } : null,
    watched: posts(o.watched),
    mine: posts(o.mine),
    skipped: list(o.skipped, 2_000),
  };
}

export const cleanHandle = (h: string) =>
  h
    .trim()
    .replace(/^https?:\/\/(www\.)?tiktok\.com\/@?/i, "")
    .replace(/^@/, "")
    .split(/[/?#\s]/)[0]
    .toLowerCase();

export const cleanTag = (t: string) => t.trim().replace(/^#/, "").toLowerCase().replace(/[^\p{L}\p{N}_]/gu, "");

// ---------------------------------------------------------------- grouping posts by product

/** Hashtags that say nothing about the product. */
const GENERIC = new Set(
  [
    "fyp", "foryou", "foryoupage", "viral", "trending", "trend", "tiktokshop", "tiktokmademebuyit", "tiktokmademebuylt", "tiktokmadebuyit", "tiktokmademebuy",
    "blackfriday", "blackfriday2026", "cybermonday", "christmas", "xmas", "christmasgift", "christmasgifts", "christmasgiftideas", "giftideas", "giftidea", "gifts",
    "gift", "giftsforhim", "giftsforher", "deal", "deals", "sale", "summersale", "springsale", "flashsale", "dealsforyoudays", "tiktokshopfinds", "tiktokshopuk",
    "spotlight", "uk", "musthave", "carousel", "photomode", "fypシ", "fy", "discoveryourgift", "christmaslist", "ad", "spon",
  ].map((t) => t.toLowerCase()),
);

export const productTags = (tags: string[]) => [...new Set(tags.map(cleanTag).filter((t) => t && !GENERIC.has(t)))];

export type ProductGroup = {
  key: string;
  tags: string[];
  posts: ShopPost[];
  views: number;
  best: ShopPost;
  median: number;
  /** Posts that did at least 5x the account's usual. */
  hits: number;
  last: string;
};

const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const a = [...xs].sort((p, q) => p - q);
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
};

/** Posts grouped by the product they're for (the hashtags beyond the generic ones), best first. */
export function groupByProduct(posts: ShopPost[]): ProductGroup[] {
  const usual = new Map<string, number>();
  for (const h of new Set(posts.map((p) => p.handle))) usual.set(h, median(posts.filter((p) => p.handle === h).map((p) => p.views)));
  const groups = new Map<string, ShopPost[]>();
  for (const p of posts) {
    const tags = productTags(p.tags);
    // The product hashtags together name the product (e.g. "fleece trespass").
    const key = tags.length ? [...tags].sort().join(" ") : "(no product hashtags)";
    groups.set(key, [...(groups.get(key) ?? []), p]);
  }
  return [...groups.entries()]
    .map(([key, list]) => {
      const sorted = [...list].sort((a, b) => b.views - a.views);
      return {
        key,
        tags: key.split(" "),
        posts: sorted,
        views: list.reduce((t, p) => t + p.views, 0),
        best: sorted[0],
        median: median(list.map((p) => p.views)),
        hits: list.filter((p) => p.views >= 5 * Math.max(1, usual.get(p.handle) ?? 0)).length,
        last: list.map((p) => p.postedAt).sort().at(-1) ?? "",
      };
    })
    .sort((a, b) => b.best.views - a.best.views);
}

/** Your posts for a product: those carrying all of its hashtags (or its brand tag when it has just one). */
export function postsFor(product: Product, posts: ShopPost[]) {
  const want = product.hashtags.map(cleanTag).filter(Boolean);
  if (!want.length) return [];
  return posts.filter((p) => {
    const have = new Set(p.tags.map(cleanTag));
    return want.every((t) => have.has(t));
  });
}

/** What to do next with a product, from how its posts have gone. */
export function verdict(posts: ShopPost[]): { label: string; tone: "good" | "bad" | "wait" } {
  if (!posts.length) return { label: "Not posted yet", tone: "wait" };
  const best = Math.max(...posts.map((p) => p.views));
  if (best >= 10_000) return { label: `Breaking out (best ${Math.round(best / 1000)}k) - make 10 more variations`, tone: "good" };
  if (best >= 2_000) return { label: "Showing promise - make 5 more with new memes and sounds", tone: "good" };
  if (posts.length >= 12) return { label: "12+ posts and nothing over 2k - drop it", tone: "bad" };
  return { label: `${posts.length} posted - keep going to 12 before judging`, tone: "wait" };
}

// ---------------------------------------------------------------- words without Claude

const pick = <T>(xs: T[], i: number) => xs[i % xs.length];

/** Slide words from templates, for when Claude isn't switched on (or for a quick batch). */
export function templateCopy(p: Pick<Product, "brand" | "name" | "forWho" | "hashtags" | "price">, count: number, tone: Tone): SlideCopy[] {
  const brand = p.brand || p.name.split(" ")[0] || "this";
  const thing = p.name.replace(new RegExp(`^${brand}\\s*`, "i"), "").split(/[|,(-]/)[0].trim().toLowerCase() || "one";
  const who = p.forWho || "him";
  const memes = [
    `Me after missing the ${brand} sale last year…`,
    `Me when I realised the ${brand} ${thing} is on offer again`,
    `Me pretending I didn't just buy another ${brand} ${thing}`,
    `Me telling everyone about the ${brand} deal before it ends`,
    `POV: you finally found the ${brand} ${thing} on sale`,
    `Me waiting all year for the ${brand} deal to come back`,
    `Me checking if the ${brand} ${thing} is still this cheap`,
  ];
  const deals =
    tone === "spicy"
      ? [`Someone priced this wrong 😭`, `How is this ${p.price || "this cheap"}?? 😭`, `This can't be right… 😭`, `They've lost their minds with this price 😭`, `${brand} what are you doing 😭`]
      : [`Lowest it's been all year 😭`, `${p.price ? `Only ${p.price} with the voucher` : "This price though"} 😭`, `Had to share this price 😭`, `Grab the voucher before it goes`, `I had to share this one 😭`];
  const gifts = [`Perfect gift for ${who} 🎁`, `Sorted ${who === "him" ? "his" : "their"} Christmas present 🎁`, `Also makes a great Christmas gift 🎁`, `${who === "him" ? "He'll" : "They'll"} love this 🎁`];
  const ctas = [`on sale here 👇👇`, `claim your voucher 👇👇`, `link here 👇👇`, `get yours here 👇`];
  const tags = p.hashtags.length ? p.hashtags.slice(0, 2) : [cleanTag(brand), cleanTag(thing.split(" ")[0] ?? "")].filter(Boolean);
  return Array.from({ length: count }, (_, i) => ({
    meme: pick(memes, i),
    deal: pick(deals, i + Math.floor(i / memes.length)),
    gift: pick(gifts, i),
    cta: pick(ctas, i + 1),
    caption: i % 3 === 0 ? pick([`${who === "him" ? "He'll" : "They'll"} love it`, "Had to share", "Gift sorted"], i) : "",
    hashtags: [...tags, pick(["blackfriday", "christmasgift", "giftideas"], i)],
    memeIdea: pick(["shocked reaction", "relieved celebration", "sad/regret", "smug side-eye", "running/rushing"], i),
    memeId: "",
  }));
}
