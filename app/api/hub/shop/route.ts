import { z } from "zod";
import { claudeEnabled, studioApiUser } from "../../../hub/_lib/studio/data";
import { apifyEnabled } from "../../../hub/_lib/studio/apify";
import { deleteImages, getShop, imageLinks, saveShop } from "../../../hub/_lib/shop/server";
import { shopAction } from "../../../hub/_lib/shop/request";
import { PRODUCT_STATUSES, TONES, readShop } from "../../../hub/_lib/shop/types";

/* TikTok Shop slideshows: GET everything (with links to its pictures), PUT
   your edits to products, memes and settings. Pictures no longer used are
   deleted from storage. */

export async function GET() {
  const auth = await studioApiUser("shop");
  if (!auth.ok) return auth.response;
  const shop = await getShop(auth.user.id);
  return Response.json({ shop, images: await imageLinks(auth.user.id, shop), claude: claudeEnabled, apify: apifyEnabled });
}

const t = (max: number) => z.string().max(max).default("");
const Copy = z.object({
  id: z.string().max(40),
  meme: t(300),
  deal: t(300),
  gift: t(300),
  cta: t(300),
  caption: t(300),
  hashtags: z.array(z.string().max(60)).max(5).default([]),
  memeIdea: t(300),
  memeId: t(40),
  usedAt: z.string().max(40).nullable().default(null),
});
const Product = z.object({
  id: z.string().max(40),
  name: t(300),
  brand: t(120),
  url: t(1_000),
  price: t(40),
  wasPrice: t(40),
  forWho: t(80),
  hashtags: z.array(z.string().max(60)).max(6).default([]),
  commission: z.number().min(0).max(100).nullable().default(null),
  notes: t(5_000),
  status: z.enum(PRODUCT_STATUSES).default("testing"),
  screenshot: t(300),
  photos: z.array(z.string().max(300)).max(12).default([]),
  priceSpot: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }).nullable().default(null),
  copy: z.array(Copy).max(200).default([]),
  addedAt: t(40),
  found: z.unknown().optional(),
});
const Body = z.object({
  products: z.array(Product).max(300),
  memes: z.array(z.object({ id: z.string().max(40), path: z.string().max(300), label: t(200), addedAt: t(40) })).max(500),
  settings: z.object({
    handle: t(100),
    watch: z.array(z.string().max(100)).max(20).default([]),
    keywords: z.array(z.string().max(60)).max(20).default([]),
    period: z.enum(["last7Day", "last30Day", "lastDay"]),
    sortBy: z.enum(["videoRevenue", "revenue", "revenueGrowth", "commissionRate", "unitsSold"]),
    tone: z.enum(TONES),
    audience: t(300),
    perDay: z.number().int().min(1).max(100),
  }),
  skipped: z.array(z.string().max(100)).max(2_000).default([]),
});

export async function PUT(request: Request) {
  return shopAction(request, Body, async ({ user, body }) => {
    const before = await getShop(user.id);
    const next = readShop({ ...before, ...body });
    const used = (s: typeof next) => new Set([...s.memes.map((m) => m.path), ...s.products.flatMap((p) => [p.screenshot, ...p.photos])].filter(Boolean));
    const keep = used(next);
    const gone = [...used(before)].filter((p) => !keep.has(p));
    const saved = await saveShop(user.id, next);
    if (gone.length) await deleteImages(user.id, gone).catch((e) => console.error("Creator Desk shop: couldn't delete pictures", e));
    return { ok: true, at: new Date().toISOString(), products: saved.products.length };
  });
}
