import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { ROOT, config } from "./store.mjs";
import { captionOf, priceLine } from "./render.mjs";
import { checkAccount, openChrome, pause, snap } from "./browser.mjs";

/* Posting one set through TikTok Studio on the web, in the tool's Chrome:
   photo post with the 3 slides, caption, a sound, the product from the
   showcase, the schedule, then Schedule (or Post). Each step saves a
   screenshot to out/browser/. Without `go` it stops before the final button
   and leaves the tab open for a person to check. */

const UPLOAD = "https://www.tiktok.com/tiktokstudio/upload";
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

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

export const productIdOf = (p) => /\/pdp\/(\d+)/.exec(p.url ?? "")?.[1] ?? "";

/** The sound for a set: its own, else the next of config.sounds in turn. */
function soundFor(product, set) {
  if (set.sound) return set.sound;
  const list = config().sounds ?? [];
  if (!list.length) return "";
  const i = Math.max(0, (product.sets ?? []).findIndex((s) => s.id === set.id));
  return list[i % list.length];
}

/** "2026-12-03 17:30" (UK time) -> parts, checked against what TikTok allows (15 minutes to 10 days ahead, 5-minute steps). */
function parseWhen(when) {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})$/.exec(String(when).trim());
  if (!m) throw new Error(`Schedule as "YYYY-MM-DD HH:MM" (UK time), not "${when}".`);
  const [, y, mo, d, h, mi] = m.map(Number);
  if (mi % 5) throw new Error("TikTok schedules in 5-minute steps: use a time ending 0 or 5.");
  return { y, mo, d, h, mi };
}

async function clickText(page, text, pick = "first") {
  const all = page.getByText(text, { exact: true });
  const n = await all.count();
  const boxes = [];
  for (let i = 0; i < n; i++) {
    const el = all.nth(i);
    if (!(await el.isVisible().catch(() => false))) continue;
    boxes.push({ el, box: await el.boundingBox() });
  }
  if (!boxes.length) throw new Error(`Couldn't find "${text}" on the page.`);
  const chosen = pick === "left" ? boxes.sort((a, b) => a.box.x - b.box.x)[0] : pick === "right" ? boxes.sort((a, b) => b.box.x - a.box.x)[0] : pick === "last" ? boxes.at(-1) : boxes[0];
  await chosen.el.click();
}

export async function postSet(product, set, { schedule, go = false } = {}) {
  const files = slideFiles(product, set);
  if (!files.length) throw new Error(`Render ${product.id} first (no slides for set ${set.id}).`);
  const productId = productIdOf(product);
  if (!productId) throw new Error(`${product.id} has no TikTok Shop link (url) to attach.`);
  const when = schedule ? parseWhen(schedule) : null;
  const caption = captionOf(set);
  const sound = soundFor(product, set);
  const { page, close } = await openChrome();
  const step = (n) => snap(page, `${set.id}-${n}`);
  page.on("dialog", (d) => d.accept().catch(() => {}));
  let ok = false;
  try {
    // The right account, or nothing happens.
    await page.goto("https://www.tiktok.com/", { waitUntil: "domcontentloaded" });
    await pause(2500);
    console.log(`Logged in as @${await checkAccount(page, config().handle)}.`);

    // 1. The slides, as a photo post.
    await page.goto(UPLOAD, { waitUntil: "domcontentloaded" });
    await pause(4000);
    await page.getByRole("tab", { name: "Photos" }).click();
    await pause(1500);
    await page.locator('input[type="file"]').last().setInputFiles(files);
    await page.getByRole("button", { name: "Add sound" }).waitFor({ timeout: 90_000 });
    await pause(3000);
    await step("1-uploaded");

    // 2. The caption, typed; a space after each hashtag closes TikTok's suggestions and keeps the tag as typed.
    const box = page.locator('[contenteditable="true"]').first();
    await box.click();
    let afterTag = false;
    for (const part of caption.split(/(#[\p{L}\p{N}_]+)/u).filter(Boolean)) {
      const text = afterTag ? part.replace(/^ /, "") : part;
      if (text) await page.keyboard.type(text, { delay: 40 });
      afterTag = part.startsWith("#");
      if (afterTag) {
        await pause(900);
        await page.keyboard.press("Space");
      }
    }
    await pause();
    await step("2-caption");

    // 3. The sound: search, use the top result.
    if (sound) {
      await page.getByRole("button", { name: "Add sound" }).click();
      await pause(2500);
      const search = page.getByPlaceholder("Search sounds");
      await search.click();
      await search.pressSequentially(sound, { delay: 45 });
      await page.keyboard.press("Enter");
      await pause(4000);
      const use = page.getByRole("button", { name: "Use", exact: true });
      if (!(await use.count())) throw new Error(`No sound found for "${sound}".`);
      await use.first().click();
      await pause(3000);
      await step("3-sound");
    }

    // 4. The product, from the showcase by its ID; its price there must match the slides.
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await pause(2000);
    await page.getByRole("button", { name: "Next" }).click();
    await pause(3000);
    const ps = page.getByPlaceholder("Search products");
    await ps.pressSequentially(productId, { delay: 35 });
    await page.keyboard.press("Enter");
    await pause(4000);
    const row = page.locator("tr").filter({ hasText: productId }).first();
    if (!(await row.count())) throw new Error(`${product.brand} ${product.name} (${productId}) isn't in your showcase. Add it in the TikTok app first, then run this again.`);
    const rowText = (await row.innerText()).replace(/\s+/g, " ");
    const shown = /£\s?([\d.]+)/.exec(rowText)?.[1];
    const slides = priceLine(product);
    if (shown && slides && !slides.includes(shown)) {
      throw new Error(`Price check: your showcase says £${shown} but the slides say "${slides}". Re-check prices and re-render before posting. Nothing was posted.`);
    }
    await row.locator('input[type="radio"], [role="radio"], label').first().click({ force: true });
    await pause(1000);
    await page.getByRole("button", { name: "Next" }).last().click();
    await pause(2500);
    if (product.linkName) {
      const name = page.getByRole("dialog").locator("input").first();
      await name.fill(product.linkName.slice(0, 30));
      await pause(600);
    }
    await page.getByRole("dialog").getByRole("button", { name: "Add", exact: true }).last().click();
    await pause(2500);
    await step("4-product");

    // 5. When: now, or scheduled (UK time).
    if (when) {
      const sched = page.getByRole("radio", { name: "Schedule" });
      await sched.scrollIntoViewIfNeeded();
      await sched.click({ force: true });
      await pause(2000);
      await page.getByText(/^\d{1,2} [A-Z][a-z]{2} 20\d\d$/).first().click();
      await pause(1200);
      // Move the calendar to the right month, then the day (outside days of other months sit at the ends).
      for (let i = 0; i < 3; i++) {
        const header = page.getByText(new RegExp(`^(${MONTHS.join("|")})$`)).first();
        const shown = MONTHS.indexOf(await header.innerText().catch(() => "")) + 1;
        if (!shown || shown === when.mo) break;
        // The ">" arrow: the right-most icon on the header's line.
        const hb = await header.boundingBox();
        const icons = await page.locator("svg").evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width }; }));
        const arrow = icons.filter((b) => b.w > 0 && Math.abs(b.y - (hb.y + hb.height / 2)) < 20 && b.x > hb.x).sort((a, b) => b.x - a.x)[0];
        if (!arrow) throw new Error("Couldn't move the calendar to the next month.");
        await page.mouse.click(arrow.x, arrow.y);
        await pause(800);
      }
      await clickText(page, String(when.d), when.d >= 20 ? "last" : "first");
      await pause(1200);
      await page.getByText(/^\d{2}:\d{2}$/).first().click();
      await pause(1200);
      await clickText(page, String(when.h).padStart(2, "0"), "left");
      await pause(700);
      await clickText(page, String(when.mi).padStart(2, "0"), "right");
      await pause(1200);
      await page.keyboard.press("Escape");
      await pause(800);
      const set = await page.getByText(/^\d{2}:\d{2}$/).first().innerText();
      if (set !== `${String(when.h).padStart(2, "0")}:${String(when.mi).padStart(2, "0")}`) throw new Error(`The time picker shows ${set}, not ${schedule}. Nothing was posted.`);
    }
    await page.getByRole("button", { name: when ? "Schedule" : "Post", exact: true }).scrollIntoViewIfNeeded();
    await step("5-ready");

    if (!go) {
      console.log(`Filled in ${product.id} / ${set.id}${when ? ` for ${schedule}` : ""} - stopped before the final button. Check the tab in the tool's Chrome; screenshots in tiktok-shop/out/browser/.`);
      return false;
    }
    await page.getByRole("button", { name: when ? "Schedule" : "Post", exact: true }).click();
    await pause(6000);
    await step("6-done");
    // TikTok moves on to the posts list (or shows a confirmation) once it's accepted.
    ok = !/\/upload/.test(page.url()) || (await page.getByText(/scheduled|posted|uploaded/i).count()) > 0;
    if (!ok) throw new Error("TikTok didn't confirm the post - check the tab and tiktok-shop/out/browser/ (it may want a verification).");
    console.log(`${when ? "Scheduled" : "Posted"}: ${product.id} / ${set.id}${when ? ` for ${schedule}` : ""}.`);
    return true;
  } catch (e) {
    await step("error").catch(() => {});
    throw e;
  } finally {
    if (go && ok) await close();
  }
}
