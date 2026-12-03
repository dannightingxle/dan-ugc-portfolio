import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { ROOT, config } from "./store.mjs";
import { captionOf } from "./render.mjs";
import { checkAccount, openChrome, pause, snap } from "./browser.mjs";

/* Posting one set through TikTok Studio on the web, in the logged-in Chrome:
   upload the 3 slides as a photo post, write the caption, attach the product,
   set the schedule, then post. Each step saves a screenshot to out/browser/.
   Without `go` it stops before the final button, so a person can check it. */

const UPLOAD = "https://www.tiktok.com/tiktokstudio/upload";

/** The rendered slides for a set (the newest render). */
export function slideFiles(product, set) {
  const out = join(ROOT, "out");
  if (!existsSync(out)) return [];
  const dirs = readdirSync(out)
    .filter((d) => d.endsWith(`-${product.id}`))
    .sort()
    .reverse();
  for (const d of dirs) {
    const sub = readdirSync(join(out, d)).find((x) => x.endsWith(`-${set.id}`));
    if (sub) return readdirSync(join(out, d, sub)).filter((f) => /^\d+\.jpg$/.test(f)).sort().map((f) => join(out, d, sub, f));
  }
  return [];
}

export async function postSet(product, set, { schedule, go = false } = {}) {
  const files = slideFiles(product, set);
  if (!files.length) throw new Error(`Render ${product.id} first (no slides for set ${set.id}).`);
  const caption = captionOf(set);
  const { page, close } = await openChrome();
  try {
    // The right account, or nothing happens.
    await page.goto("https://www.tiktok.com/", { waitUntil: "domcontentloaded" });
    await pause(2500);
    const who = await checkAccount(page, config().handle);
    console.log(`Logged in as @${who}.`);
    await page.goto(UPLOAD, { waitUntil: "domcontentloaded" });
    await pause(4000);
    if (/login/i.test(page.url())) throw new Error("Not logged in - run: node tiktok-shop/shop.mjs login");

    // 1. The slides, as one photo post.
    const input = page.locator('input[type="file"]').first();
    await input.waitFor({ state: "attached", timeout: 30_000 });
    await input.setInputFiles(files);
    await pause(6000);
    await snap(page, `${set.id}-1-uploaded`);

    // 2. The caption: TikTok fills the box with the file name, so clear it first.
    const box = page.locator('[contenteditable="true"]').first();
    await box.waitFor({ timeout: 30_000 });
    await box.click();
    await page.keyboard.press(process.platform === "darwin" ? "Meta+A" : "Control+A");
    await page.keyboard.press("Backspace");
    for (const part of caption.split(/(#[\p{L}\p{N}_]+)/u).filter(Boolean)) {
      await page.keyboard.type(part, { delay: 35 });
      // A hashtag opens a suggestions list: a space closes it and keeps the tag as typed.
      if (part.startsWith("#")) {
        await pause(700);
        await page.keyboard.press("Space");
      }
    }
    await pause();
    await snap(page, `${set.id}-2-caption`);

    // 3. The product link and 4. the schedule: wired up once we've seen TikTok Studio's controls (see out/browser/).
    await snap(page, `${set.id}-3-ready`);
    if (schedule) console.log(`(Scheduling for ${schedule} isn't wired up yet - it would post now.)`);

    if (!go) {
      console.log(`Filled in ${product.id} / ${set.id}. Stopped before posting (pass --go to post). Screenshots in tiktok-shop/out/browser/`);
      return false;
    }
    throw new Error("Posting is switched off until the product-link and schedule steps are in.");
  } finally {
    // A dry run leaves its tab open for a person to look at.
    if (go) await close();
  }
}
