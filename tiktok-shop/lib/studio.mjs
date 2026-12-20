import { checkAccount, openChrome, pause } from "./browser.mjs";
import { config } from "./store.mjs";

/* What TikTok itself says is posted or scheduled: TikTok Studio's Posts list, read in the tool's Chrome (free, and
   the truth - our own records can miss a post that went through just as a run died). Changes nothing. */

const SCHEDULED = 140; // the list's status for a post waiting for its time

/** Our posts and scheduled posts, newest first, back to `days` ago: { id, caption, at (ms), scheduled, public, views, likes }. */
export async function studioPosts({ days = 2 } = {}) {
  const { page, close } = await openChrome();
  const found = new Map();
  let end = false;
  let reads = 0;
  const reading = new Set();
  page.on("response", (r) => {
    if (!r.url().includes("/creator/manage/item_list/")) return;
    const job = r
      .json()
      .then((j) => {
        if (j.status_code !== 0) return;
        reads++;
        // Studio asks for the list several ways at once (a 1-item one too): only a full page can say it's the last.
        if (j.has_more === false && (j.item_list ?? []).length !== 1) end = true;
        for (const i of j.item_list ?? []) found.set(i.item_id, i);
      })
      .catch(() => {});
    reading.add(job);
    job.finally(() => reading.delete(job));
  });
  try {
    await page.goto("https://www.tiktok.com/", { waitUntil: "domcontentloaded" });
    await pause(2500);
    await checkAccount(page, config().handle);
    await page.goto("https://www.tiktok.com/tiktokstudio/content", { waitUntil: "domcontentloaded" });
    await pause(6000);
    const since = Date.now() - days * 864e5;
    const oldest = () => Math.min(...[...found.values()].map((i) => Number(i.post_time) * 1000));
    let still = 0;
    for (let i = 0; i < 80 && !end && !(found.size && oldest() < since) && still < 12; i++) {
      const before = found.size;
      await page.mouse.move(700, 500);
      await page.mouse.wheel(0, 3000);
      await pause(900);
      still = found.size === before ? still + 1 : 0;
    }
    await Promise.all(reading);
    if (!reads) throw new Error("TikTok Studio's Posts list didn't load.");
    // Not reaching back far enough would look like missing posts, and make us schedule them twice.
    if (!end && (!found.size || oldest() >= since)) throw new Error("TikTok Studio's Posts list didn't load far enough back to count the posts.");
    return [...found.values()]
      .map((i) => ({
        id: String(i.item_id),
        caption: String(i.desc ?? ""),
        at: Number(i.post_time) * 1000,
        scheduled: i.status === SCHEDULED,
        public: i.visibility === 1,
        views: Number(i.play_count) || 0,
        likes: Number(i.like_count) || 0,
        saves: Number(i.favorite_count) || 0,
        slideshow: i.item_type === 2,
      }))
      .filter((p) => p.at >= since)
      .sort((a, b) => b.at - a.at);
  } finally {
    await close();
  }
}

/** The same posts in the shape the report uses (what it gets from Apify), for when Apify can't be used. */
export const asReportPosts = (posts, handle) =>
  posts
    .filter((p) => !p.scheduled)
    .map((p) => ({
      handle,
      url: `https://www.tiktok.com/@${handle}/video/${p.id}`,
      views: p.views,
      likes: p.likes,
      saves: p.saves,
      postedAt: new Date(p.at).toISOString(),
      caption: p.caption,
      tags: [...p.caption.matchAll(/#([\p{L}\p{N}_]+)/gu)].map((m) => m[1].toLowerCase()),
      slideshow: p.slideshow,
      shopLink: true,
      ad: false,
      slides: [],
      sound: "",
    }));
