import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { adminClient } from "../supabase/admin";
import { StudioError, ask } from "../studio/claude";
import { apifyEnabled, runActor } from "../studio/apify";
import { SYSTEM_SHOP_COPY, SYSTEM_SHOP_READ } from "./prompts";
import { CopyResult, SHOP_ID, cleanHandle, cleanTag, readPost, readShop, type CopySet, type Found, type Product, type ShopData, type ShopPost } from "./types";

/* TikTok Shop slideshows, on the server: stored as a workspace row under
   SHOP_ID, with its pictures (shop screenshots, product shots, reaction memes)
   in a private storage bucket the browser uploads to and reads by signed link. */

export async function getShop(userId: string): Promise<ShopData> {
  const { data, error } = await adminClient().from("hub_workspaces").select("data").eq("user_id", userId).eq("project_id", SHOP_ID).maybeSingle<{ data: unknown }>();
  if (error) throw error;
  return readShop(data?.data);
}

export async function saveShop(userId: string, shop: ShopData): Promise<ShopData> {
  const { error } = await adminClient().from("hub_workspaces").upsert({ user_id: userId, project_id: SHOP_ID, data: shop, updated_at: new Date().toISOString() });
  if (error) throw error;
  return shop;
}

/** Read, change and save in one go (the latest copy, so two quick actions don't undo each other). */
export async function updateShop(userId: string, change: (shop: ShopData) => ShopData | Promise<ShopData>) {
  return saveShop(userId, await change(await getShop(userId)));
}

// ---------------------------------------------------------------- pictures

const BUCKET = "shop-slides";
const IMAGE_EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

async function bucket() {
  const storage = adminClient().storage;
  const { data } = await storage.getBucket(BUCKET);
  if (!data) {
    const { error } = await storage.createBucket(BUCKET, { public: false });
    if (error && !/already exists/i.test(error.message)) throw error;
  }
  return storage.from(BUCKET);
}

/** A one-off link to upload one picture, and where it'll be. */
export async function imageUploadUrl(userId: string, type: string) {
  const ext = IMAGE_EXT[type];
  if (!ext) throw new StudioError("Use a JPEG, PNG or WebP picture.");
  const path = `${userId}/${randomUUID()}.${ext}`;
  const { data, error } = await (await bucket()).createSignedUploadUrl(path);
  if (error || !data) throw error ?? new Error("no upload link");
  return { path, token: data.token, bucket: BUCKET };
}

const mine = (userId: string, path: string) => path.startsWith(`${userId}/`) && /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp)$/.test(path);

/** Links to look at every picture the shop data uses (good for 6 hours). */
export async function imageLinks(userId: string, shop: ShopData): Promise<Record<string, string>> {
  const paths = [...new Set([...shop.memes.map((m) => m.path), ...shop.products.flatMap((p) => [p.screenshot, ...p.photos])].filter((p) => p && mine(userId, p)))];
  if (!paths.length) return {};
  const { data, error } = await (await bucket()).createSignedUrls(paths, 6 * 3600);
  if (error) {
    console.error("Creator Desk shop: couldn't sign picture links", error);
    return {};
  }
  return Object.fromEntries((data ?? []).flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl]] : [])));
}

export async function deleteImages(userId: string, paths: string[]) {
  const own = paths.filter((p) => mine(userId, p));
  if (own.length) await (await bucket()).remove(own);
}

/** A picture as base64, for Claude to look at. */
async function imageBlock(userId: string, path: string) {
  if (!path || !mine(userId, path)) return null;
  const { data, error } = await (await bucket()).download(path);
  if (error || !data) return null;
  const media = path.endsWith(".png") ? "image/png" : path.endsWith(".webp") ? "image/webp" : "image/jpeg";
  return { type: "image" as const, source: { type: "base64" as const, media_type: media as "image/png" | "image/jpeg" | "image/webp", data: Buffer.from(await data.arrayBuffer()).toString("base64") } };
}

// ---------------------------------------------------------------- the product finder

type Item = Record<string, unknown>;
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const str = (v: unknown) => (typeof v === "string" ? v : "");

/** UK TikTok Shop products ranked by sales (lergassy/tiktok-shop-top-products-scraper: about $0.07 per 25 products, plus a start fee). */
export async function findProducts(userId: string): Promise<ShopData> {
  if (!apifyEnabled) throw new StudioError("Add APIFY_TOKEN in Vercel to switch on the product finder.");
  const shop = await getShop(userId);
  const { keywords, period, sortBy } = shop.settings;
  const per = 25;
  const items = await runActor(
    "lergassy/tiktok-shop-top-products-scraper",
    { country: "GB", period, sortBy, maxResultsPerSource: per, ...(keywords.length ? { keywords: keywords.slice(0, 12) } : {}) },
    180,
  );
  const rows: Found[] = items
    .filter((i) => str(i.type) === "product" && str(i.title))
    .map((i) => ({
      productId: str(i.productId),
      title: str(i.title).slice(0, 500),
      url: str(i.url),
      rank: num(i.rank),
      revenue: num(i.revenue),
      videoRevenue: num(i.videoRevenue),
      liveRevenue: num(i.liveRevenue),
      units: num(i.unitsSold),
      price: num(i.avgSellingPrice),
      growth: num(i.revenueGrowthPercent),
      commission: num(i.commissionRatePercent),
      launchDate: str(i.launchDate),
      source: str(i.sourceInput) || str(i.source) || "UK top products",
    }));
  const notices = items.filter((i) => str(i.type) === "notice").map((i) => str(i.notice));
  const cost = notices.find((t) => /charged/i.test(t))?.replace(/^Run summary:\s*/i, "") ?? "";
  const problems = notices.filter((t) => !/charged|run summary/i.test(t)).slice(0, 5);
  if (!rows.length && !problems.length) problems.push("No products came back - try fewer or broader words.");
  return updateShop(userId, (s) => ({ ...s, find: { at: new Date().toISOString(), rows, problems, cost } }));
}

// ---------------------------------------------------------------- slideshow accounts

function toPost(i: Item): ShopPost | null {
  const author = (i.authorMeta ?? {}) as Item;
  const music = (i.musicMeta ?? {}) as Item;
  const slides = (Array.isArray(i.slideshowImageLinks) ? i.slideshowImageLinks : []) as Item[];
  const tags = (Array.isArray(i.hashtags) ? i.hashtags : []) as Item[];
  return readPost({
    handle: (str(author.name) || str(i.input)).toLowerCase(),
    url: str(i.webVideoUrl),
    views: num(i.playCount),
    likes: num(i.diggCount),
    shares: num(i.shareCount),
    saves: num(i.collectCount),
    comments: num(i.commentCount),
    postedAt: str(i.createTimeISO),
    caption: str(i.text),
    tags: tags.length ? tags.map((t) => cleanTag(str(t.name))) : [...str(i.text).matchAll(/#([\p{L}\p{N}_]+)/gu)].map((m) => cleanTag(m[1])),
    slideshow: i.isSlideshow === true,
    shopLink: i.hasTikTokShopProduct === true,
    slides: slides.map((x) => str(x.downloadLink) || str(x.tiktokLink)).filter(Boolean),
    sound: str(music.musicName),
  });
}

/** The latest posts of the slideshow accounts you watch (or your own), via clockworks/tiktok-scraper (about $0.003 a post). */
export async function scanAccounts(userId: string, which: "watched" | "mine", perAccount = 60): Promise<ShopData> {
  if (!apifyEnabled) throw new StudioError("Add APIFY_TOKEN in Vercel to read TikTok accounts.");
  const shop = await getShop(userId);
  const handles = which === "mine" ? [shop.settings.handle].filter(Boolean) : shop.settings.watch;
  if (!handles.length) throw new StudioError(which === "mine" ? "Add your TikTok Shop account's handle in Settings first." : "Add at least one slideshow account to watch first.");
  const problems: string[] = [];
  const items = await runActor(
    "clockworks/tiktok-scraper",
    { profiles: handles.map(cleanHandle), resultsPerPage: Math.min(100, perAccount), profileSorting: "latest", excludePinnedPosts: true, proxyCountryCode: "GB" },
    240,
  ).catch((e: Error) => (problems.push(e.message), [] as Item[]));
  const posts = items.filter((i) => !i.error && str(i.webVideoUrl)).map(toPost).filter((p): p is ShopPost => p !== null);
  for (const h of handles) if (!problems.length && !posts.some((p) => p.handle === cleanHandle(h))) problems.push(`Nothing found for @${h} - check the handle (private accounts can't be read).`);
  return updateShop(userId, (s) => ({ ...s, [which]: { at: new Date().toISOString(), posts, problems } }));
}

// ---------------------------------------------------------------- Claude: reading a screenshot, writing slide words

const ReadResult = z.object({
  name: z.string().describe("The product's name, short (under 60 characters), without the brand"),
  brand: z.string(),
  price: z.string().describe("The lowest price you can pay as shown, with £, e.g. £6.79 (the voucher/flash price if there is one)"),
  wasPrice: z.string().describe("The crossed-out original price with £, or empty"),
  forWho: z.string().describe("Who it's most likely bought as a gift for: him, her, kids, gamers, the home…"),
  hashtags: z.array(z.string()).describe("2 hashtags without #: the brand as one word, then the product type as one word"),
  priceX: z.number().describe("Where the lowest price's text is centred, as a fraction of the picture's width (0-1)"),
  priceY: z.number().describe("Where the lowest price's text is centred, as a fraction of the picture's height (0-1)"),
  notes: z.string().describe("Anything useful seen: discount %, 'lowest price' badge, flash-sale timer, sold count, rating"),
});

/** Fill a product in from its shop screenshot: name, prices, who it's for, hashtags and where the price is. */
export async function readScreenshot(userId: string, productId: string): Promise<ShopData> {
  const shop = await getShop(userId);
  const product = shop.products.find((p) => p.id === productId);
  if (!product) throw new StudioError("That product isn't there any more.");
  const img = await imageBlock(userId, product.screenshot);
  if (!img) throw new StudioError("Add the shop screenshot first.");
  const r = await ask({ system: SYSTEM_SHOP_READ, content: [img, { type: "text", text: "Read this TikTok Shop product page screenshot." }], schema: ReadResult, effort: "low" });
  return updateShop(userId, (s) => ({
    ...s,
    products: s.products.map((p) =>
      p.id !== productId
        ? p
        : {
            ...p,
            name: p.name || r.name,
            brand: p.brand || r.brand,
            price: r.price || p.price,
            wasPrice: r.wasPrice || p.wasPrice,
            forWho: p.forWho || r.forWho,
            hashtags: p.hashtags.length ? p.hashtags : r.hashtags.map(cleanTag).filter(Boolean).slice(0, 3),
            priceSpot: { x: Math.min(1, Math.max(0, r.priceX)), y: Math.min(1, Math.max(0, r.priceY)) },
            notes: p.notes || r.notes,
          },
    ),
  }));
}

/** Write fresh slide words for a product: each set a different angle, matched to a meme from the library where one fits. */
export async function writeCopy(userId: string, productId: string, count: number): Promise<ShopData> {
  const shop = await getShop(userId);
  const product = shop.products.find((p) => p.id === productId);
  if (!product) throw new StudioError("That product isn't there any more.");
  const img = await imageBlock(userId, product.screenshot);
  const { tone, audience } = shop.settings;
  const others = shop.products.filter((p) => p.id !== product.id && p.copy.length).slice(0, 5);
  const context = [
    `Audience: ${audience || "UK TikTok Shop buyers"}`,
    `Tone: ${tone === "spicy" ? "SPICY - edgier, mock-outrage about the price ('someone priced this wrong 😭') is allowed, but still never claim it's sold out, a mistake or ending unless the notes say so." : "SAFE - punchy and fun but every claim true: no 'pricing error', 'sold out', 'someone's getting fired' or fake urgency."}`,
    `Dan's meme library (pick memeId from these where one suits the line):\n${shop.memes.map((m) => `- ${m.id}: ${m.label || "(no label)"}`).join("\n") || "(empty - leave memeId blank and describe the reaction image in memeIdea)"}`,
    others.length && `Lines already used for other products (don't repeat them word for word):\n${others.flatMap((p) => p.copy.slice(0, 4).map((c) => `- ${c.meme} | ${c.deal}`)).join("\n")}`,
  ]
    .filter(Boolean)
    .join("\n\n");
  const facts = [
    `Product: ${product.brand} ${product.name}`.trim(),
    product.price && `Price now: ${product.price}${product.wasPrice ? ` (was ${product.wasPrice})` : ""}`,
    product.forWho && `Gift for: ${product.forWho}`,
    product.hashtags.length && `Hashtags to use: ${product.hashtags.join(", ")}`,
    product.notes && `Notes: ${product.notes}`,
    product.copy.length && `Already written for this product (write new angles):\n${product.copy.slice(0, 20).map((c) => `- ${c.meme} | ${c.deal} | ${c.gift}`).join("\n")}`,
    `Today is ${new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}.`,
    `Write ${count} sets.`,
  ]
    .filter(Boolean)
    .join("\n");
  const r = await ask({ system: SYSTEM_SHOP_COPY, context, content: [...(img ? [img] : []), { type: "text", text: facts }], schema: CopyResult, effort: "low" });
  const ids = new Set(shop.memes.map((m) => m.id));
  const fresh: CopySet[] = r.sets.slice(0, count).map((c) => ({
    ...c,
    hashtags: c.hashtags.map(cleanTag).filter(Boolean).slice(0, 4),
    memeId: ids.has(c.memeId) ? c.memeId : "",
    id: randomUUID().slice(0, 8),
    usedAt: null,
  }));
  return updateShop(userId, (s) => ({ ...s, products: s.products.map((p) => (p.id === productId ? { ...p, copy: [...fresh, ...p.copy].slice(0, 200) } : p)) }));
}

export type { Product };
