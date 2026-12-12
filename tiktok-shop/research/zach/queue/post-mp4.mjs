import { makeVideo } from "/Users/dan/dansdailydeals/tiktok-shop/lib/video.mjs";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { HOME, ROOT, config } from "/Users/dan/dansdailydeals/tiktok-shop/lib/store.mjs";
import { captionOf, priceLine, pricesOnSlides } from "/Users/dan/dansdailydeals/tiktok-shop/lib/render.mjs";
import { checkAccount, dismissTips, openChrome, pause, snap } from "/Users/dan/dansdailydeals/tiktok-shop/lib/browser.mjs";

/* Posting one set through TikTok Studio on the web, in the tool's Chrome:
   photo post with the 3 slides, caption, a sound, the product from the
   showcase, the schedule, then Schedule (or Post). Each step saves a
   screenshot to out/browser/. Without `go` it stops before the final button
   and leaves the tab open for a person to check. */

const UPLOAD = "https://www.tiktok.com/tiktokstudio/upload";
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** The rendered slides for a set (the newest render). */
export function slideFiles(product, set) {
  const out = join(HOME, "out");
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

/** Click the visible element with exactly this text inside the popup next to `anchor` (a picker's box), so
    numbers elsewhere on the page (the preview's "1/3", other dates) are never picked. */
async function clickNear(page, text, anchor, pick = "first") {
  const all = page.getByText(text, { exact: true });
  const found = [];
  for (let i = 0; i < (await all.count()); i++) {
    const el = all.nth(i);
    const b = await el.boundingBox().catch(() => null);
    if (!b || !(await el.isVisible())) continue;
    const cx = b.x + b.width / 2;
    const cy = b.y + b.height / 2;
    const inside = cx >= anchor.x - 30 && cx <= anchor.x + 500 && cy >= anchor.y - 520 && cy <= anchor.y + anchor.height + 520;
    const onAnchor = cy >= anchor.y && cy <= anchor.y + anchor.height && cx >= anchor.x && cx <= anchor.x + anchor.width;
    if (inside && !onAnchor) found.push({ el, b });
  }
  if (!found.length) throw new Error(`Couldn't find "${text}" in the picker.`);
  const order = { first: (a, b) => a.b.y - b.b.y || a.b.x - b.b.x, last: (a, b) => b.b.y - a.b.y || b.b.x - a.b.x, left: (a, b) => a.b.x - b.b.x, right: (a, b) => b.b.x - a.b.x };
  found.sort(order[pick]);
  await found[0].el.click();
}

/** An hour or minute in the time picker. Its lists scroll (with 21:45 showing, 08 is out of sight), so pick the
    option by name (e.g. "Hours 08") and scroll it into view; fall back to looking near the box. */
async function pickTime(page, list, value, anchor, pick) {
  const opt = page.getByRole("listbox", { name: list }).getByRole("option", { name: `${list} ${value}`, exact: true });
  if (await opt.count()) {
    await opt.first().scrollIntoViewIfNeeded();
    await pause(300);
    await opt.first().click();
    return;
  }
  await clickNear(page, value, anchor, pick);
}

export async function postSet(product, set, { schedule, go = false } = {}) {
  const files = [set.video];
  if (!files.length) throw new Error(`Render ${product.id} first (no slides for set ${set.id}).`);
  const productId = productIdOf(product);
  if (!productId) throw new Error(`${product.id} has no TikTok Shop link (url) to attach.`);
  const when = schedule ? parseWhen(schedule) : null;
  const caption = captionOf(set);
  const sound = soundFor(product, set);
  const asVideo = config().postAs === "video";
  const { page, close, detach } = await openChrome();
  const step = (n) => snap(page, `${set.id}-${n}`);
  page.on("dialog", (d) => d.accept().catch(() => {}));
  let ok = false;
  try {
    // The right account, or nothing happens.
    await page.goto("https://www.tiktok.com/", { waitUntil: "domcontentloaded" });
    await pause(2500);
    console.log(`Logged in as @${await checkAccount(page, config().handle)}.`);

    // 1. The slides, as a photo post - or, for an account that can only tag products on videos (config.json
    //    "postAs": "video"), as a short video made from them (lib/video.mjs).
    await page.goto(UPLOAD, { waitUntil: "domcontentloaded" });
    await pause(4000);
    if (asVideo) {
      // The product's AI clips (from `clip`), one per set in turn, as the middle shot; none yet → slides only.
      // config.json "useClips": false turns the AI clips off (videos are then slides only).
      const clips = (config().useClips === false ? [] : product.clips ?? []).map((c) => join(ROOT, c)).filter((c) => existsSync(c));
      const idx = Math.max(0, (product.sets ?? []).findIndex((s) => s.id === set.id));
      await page.locator('input[type="file"]').last().setInputFiles(files);
      await page.locator('[contenteditable="true"]').first().waitFor({ timeout: 90_000 });
      // Wait for the upload to finish (Studio shows "Uploaded" once it has the whole file).
      await page.getByText(/^Uploaded\b/).first().waitFor({ timeout: 240_000 });
      await pause(3000);
      await dismissTips(page);
    } else {
      await page.getByRole("tab", { name: "Photos" }).click();
      await pause(1500);
      await page.locator('input[type="file"]').last().setInputFiles(files);
      await page.getByRole("button", { name: "Add sound" }).waitFor({ timeout: 90_000 });
      await pause(3000);
    }
    await step("1-uploaded");

    // 2. The caption, typed; a space after each hashtag closes TikTok's suggestions and keeps the tag as typed.
    const box = page.locator('[contenteditable="true"]').first();
    await box.click();
    // A video upload starts with its file name in the box ("video"): clear whatever is there first.
    await page.keyboard.press("Meta+A");
    await page.keyboard.press("Backspace");
    await pause(400);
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
    if (sound && asVideo) {
      // A video's sound goes on in Studio's editor: Sounds → search → the top result's "+" → Save. The video's own
      // track is silent, so the song is all you hear. If nothing is found it goes up silent and says so.
      await page.getByRole("button", { name: "Sounds", exact: true }).first().click();
      await pause(4000);
      await dismissTips(page);
      const search = page.getByPlaceholder("Search sounds");
      await search.click();
      await search.pressSequentially(sound, { delay: 45 });
      await page.keyboard.press("Enter");
      await pause(5000);
      const hit = page.getByRole("listitem").filter({ hasText: /\d\d:\d\d · / }).first();
      if (await hit.count()) {
        const name = (await hit.innerText()).replace(/\s+/g, " ").trim();
        await hit.hover();
        await pause(500);
        await hit.getByRole("button").last().click();
        await pause(3500);
        await dismissTips(page);
        const db = page.getByRole("textbox", { name: "dB" });
        await db.click(); await page.keyboard.press("Meta+A"); await page.keyboard.type("-20"); await page.keyboard.press("Enter");
        await pause(1500);
        const vol = await db.inputValue();
        if (!/^[-−]20(\.0)?$/.test(vol)) throw new Error(`Sound volume shows "${vol}", not -20. Nothing was posted.`);
        console.log(`Sound volume: ${vol} dB`);
        await step("3-sound");
        await page.getByRole("button", { name: "Save", exact: true }).click();
        await pause(6000);
        console.log(`Sound: ${name}`);
      } else {
        throw new Error("sound not found");
        await page.getByRole("button", { name: "Cancel", exact: true }).click().catch(() => {});
        await pause(2000);
      }
    }
    if (sound && !asVideo) {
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
    if (/\bUnavailable\b/i.test(rowText)) throw new Error(`${product.brand} ${product.name} (${productId}) is unavailable in your showcase (sold out or delisted). Nothing was posted.`);
    const shown = /£\s?([\d.]+)/.exec(rowText)?.[1];
    const slides = priceLine(product);
    if (pricesOnSlides() && shown && slides && !slides.includes(shown)) {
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
      // The first scheduled video on an account asks to let TikTok keep the video until it goes out (Dan agreed, 11 Dec).
      const keep = page.getByRole("dialog").filter({ hasText: "saved for scheduled posting" });
      if (await keep.count()) {
        await keep.getByRole("button", { name: "Allow", exact: true }).click();
        await pause(2000);
      }
      const dateBox = page.getByText(/^\d{1,2} [A-Z][a-z]{2} 20\d\d$/).first();
      const db = await dateBox.boundingBox();
      await dateBox.click();
      await pause(1200);
      // Move the calendar to the right month, then the day (other months' days sit at the ends of the grid).
      for (let i = 0; i < 3; i++) {
        const header = page.getByText(new RegExp(`^(${MONTHS.join("|")})$`)).first();
        const shown = MONTHS.indexOf(await header.innerText().catch(() => "")) + 1;
        if (!shown || shown === when.mo) break;
        const hb = await header.boundingBox();
        const icons = await page.locator("svg").evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width }; }));
        const arrow = icons.filter((b) => b.w > 0 && Math.abs(b.y - (hb.y + hb.height / 2)) < 20 && b.x > hb.x).sort((a, b) => b.x - a.x)[0];
        if (!arrow) throw new Error("Couldn't move the calendar to the next month.");
        await page.mouse.click(arrow.x, arrow.y);
        await pause(800);
      }
      await clickNear(page, String(when.d), db, when.d >= 20 ? "last" : "first");
      await pause(1200);
      const timeBox = page.getByText(/^\d{2}:\d{2}$/).first();
      const tb = await timeBox.boundingBox();
      await timeBox.click();
      await pause(1200);
      await pickTime(page, "Hours", String(when.h).padStart(2, "0"), tb, "left");
      await pause(700);
      await pickTime(page, "Minutes", String(when.mi).padStart(2, "0"), tb, "right");
      await pause(1200);
      await page.keyboard.press("Escape");
      await pause(800);
      const dateNow = await page.getByText(/^\d{1,2} [A-Z][a-z]{2} 20\d\d$/).first().innerText();
      const timeNow = await page.getByText(/^\d{2}:\d{2}$/).first().innerText();
      const wantDate = `${when.d} ${MONTHS[when.mo - 1].slice(0, 3)} ${when.y}`;
      const wantTime = `${String(when.h).padStart(2, "0")}:${String(when.mi).padStart(2, "0")}`;
      if (dateNow !== wantDate || timeNow !== wantTime) throw new Error(`The schedule shows ${dateNow} ${timeNow}, not ${wantDate} ${wantTime}. Nothing was posted.`);
    }
    // AI label
    const aigc = page.locator('[data-e2e="aigc_container"]');
    const aiOn = async () => (await aigc.locator('[aria-checked="true"]').count()) > 0;
    if (!(await aigc.isVisible().catch(() => false))) { const more = page.getByText(/^Show more$/).first(); if (await more.count()) await more.click(); await pause(1500); }
    if (!(await aiOn())) {
      await aigc.locator(".Switch__content").click(); await pause(1500);
      const dlg = page.getByRole("dialog").getByRole("button", { name: /^(Turn on|OK|Confirm|Got it)$/ });
      if (await dlg.count()) { await snap(page, "ai-dialog"); await dlg.last().click(); await pause(1500); }
    }
    if (!(await aiOn())) throw new Error("AI-generated label didn't turn on. Nothing was posted.");
    console.log("AI label: on");
    const capNow = (await page.locator('[contenteditable="true"]').first().innerText()).replace(/\s+/g, " ").trim();
    console.log("Caption box:", capNow);
    if (!capNow.startsWith(set.caption.slice(0, 20))) throw new Error("Caption changed. Nothing was posted.");
    console.log("Schedule shows:", await page.getByText(/^\d{1,2} [A-Z][a-z]{2} 20\d\d$/).first().innerText(), await page.getByText(/^\d{2}:\d{2}$/).first().innerText());
    await page.getByRole("button", { name: when ? "Schedule" : "Post", exact: true }).scrollIntoViewIfNeeded();
    await step("5-ready");

    if (!go) {
      console.log(`Filled in ${product.id} / ${set.id}${when ? ` for ${schedule}` : ""} - stopped before the final button. Check the tab in the tool's Chrome; screenshots in tiktok-shop/out/browser/.`);
      return false;
    }
    await page.getByRole("button", { name: when ? "Schedule" : "Post", exact: true }).click();
    await pause(6000);
    await step("6-done");
    // TikTok moves on to the Posts list once it's accepted; a scheduled post is listed there with its time.
    await page.waitForURL(/tiktokstudio\/content/, { timeout: 60_000 }).catch(() => {});
    ok = /tiktokstudio\/content/.test(page.url());
    if (!ok) throw new Error("TikTok didn't confirm the post - check the tab and tiktok-shop/out/browser/ (it may want a verification).");
    if (when) {
      const h12 = ((when.h + 11) % 12) + 1;
      const label = `${when.d} ${MONTHS[when.mo - 1].slice(0, 3)}, ${h12}:${String(when.mi).padStart(2, "0")} ${when.h < 12 ? "am" : "pm"}`;
      let listed = false;
      for (let i = 0; i < 3 && !listed; i++) {
        await pause(4000);
        listed = (await page.getByText(label).count()) > 0;
        if (!listed) await page.reload({ waitUntil: "domcontentloaded" }).catch(() => {});
      }
      await step("6-listed");
      if (!listed) console.log(`(Couldn't see "${label}" in the Posts list yet - TikTok accepted it; check later.)`);
    }
    console.log(`${when ? "Scheduled" : "Posted"}: ${product.id} / ${set.id}${when ? ` for ${schedule}` : ""}.`);
    return true;
  } catch (e) {
    await step("error").catch(() => {});
    throw e;
  } finally {
    // A finished post closes its tab; a dry run or a problem leaves it open for a person to look at.
    if (go && ok) await close();
    else await detach();
  }
}

/** Set one post to "Only me" (Studio calls it "Private"): TikTok Studio, Posts, its row's Privacy menu. Checks the row says
    "Private" afterwards. Without `go` it opens the menu, saves a screenshot and closes it, changing nothing. */
export async function hidePost(caption, { go = true } = {}) {
  const norm = (s) => String(s ?? "").replace(/\s+/g, " ").trim().toLowerCase();
  const { page, close, detach } = await openChrome();
  page.on("dialog", (d) => d.accept().catch(() => {}));
  let ok = false;
  try {
    await page.goto("https://www.tiktok.com/", { waitUntil: "domcontentloaded" });
    await pause(2500);
    await checkAccount(page, config().handle);
    const find = async () => {
      await page.goto("https://www.tiktok.com/tiktokstudio/content", { waitUntil: "domcontentloaded" });
      await pause(5000);
      const search = page.getByPlaceholder("Search for post description");
      await search.fill(caption.split("#")[0].trim().slice(0, 60));
      await page.keyboard.press("Enter");
      await pause(4000);
      const links = page.locator('a[href*="/video/"]');
      for (let i = 0; i < (await links.count()); i++) {
        const l = links.nth(i);
        if (norm(await l.innerText().catch(() => "")) === norm(caption) || norm(await l.getAttribute("aria-label").catch(() => "")) === norm(caption)) return l.getAttribute("href");
      }
      // TikTok shortens long captions in the list: fall back to the start of it, if only one post matches.
      const start = norm(caption).slice(0, 40);
      const hits = [];
      for (let i = 0; i < (await links.count()); i++) if (norm(await links.nth(i).innerText().catch(() => "")).startsWith(start)) hits.push(links.nth(i));
      if (hits.length === 1) return hits[0].getAttribute("href");
      throw new Error(hits.length ? `${hits.length} posts start "${start}" - not sure which` : `couldn't find the post "${caption}" in TikTok Studio`);
    };
    // TikTok Studio's Privacy menu: Public / Friends / Private ("Private" is what the app calls "Only me").
    const privacy = /^(Public|Everyone|Friends|Followers|Only me|Private)\b/;
    const hidden = /^(Only me|Private)\b/;
    // The post's row: the innermost block holding both its link and a Privacy button (found by the link's address,
    // since a locator inside `has` is matched within each block).
    const linkTo = (href) => page.locator(`a[href="${href}"]`);
    const rowOf = (href) => page.locator("div").filter({ has: linkTo(href) }).filter({ has: page.getByRole("button", { name: privacy }) }).last();
    let href = await find();
    let link = linkTo(href).first();
    let row = rowOf(href);
    await link.hover();
    await pause(1200);
    const button = row.getByRole("button", { name: privacy }).first();
    if (hidden.test(await button.innerText())) {
      ok = true;
      return console.log(`Already private: "${caption}"`);
    }
    await button.click();
    await pause(1500);
    await snap(page, "hide-menu");
    const choice = page.getByRole("dialog").getByText(/^(Private|Only me)$/);
    if (!(await choice.count())) {
      await page.keyboard.press("Escape");
      throw new Error(`no "Private" in the post's Privacy menu - see the hide-menu screenshot in tiktok-shop/out/browser/`);
    }
    if (!go) {
      await page.keyboard.press("Escape");
      ok = true;
      return console.log(`Test: the post's Privacy menu has "${await choice.first().innerText()}" (screenshot saved). Nothing changed.`);
    }
    await choice.last().click();
    await pause(2500);
    // Some changes ask to confirm.
    const confirm = page.getByRole("button", { name: /^(Confirm|OK|Change|Save)$/ });
    if (await confirm.count()) {
      await confirm.last().click();
      await pause(2500);
    }
    await snap(page, "hide-done");
    href = await find();
    row = rowOf(href);
    if (!hidden.test(await row.getByRole("button", { name: privacy }).first().innerText().catch(() => ""))) {
      await snap(page, "hide-check");
      throw new Error(`TikTok still doesn't show "Private" for "${caption}"`);
    }
    ok = true;
  } finally {
    if (ok) await close();
    else await detach();
  }
}
