import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./store.mjs";

/* A real Chrome window on Dan's Mac, with its own profile kept in
   tiktok-shop/.chrome-profile (logged in to TikTok once with `login`, and
   remembered). Every step can save a screenshot and the page's structure to
   out/browser/, so Claude can see what TikTok Studio is showing. */

const { chromium } = createRequire(import.meta.url)("playwright");
export const PROFILE = join(ROOT, ".chrome-profile");
export const LOGS = join(ROOT, "out", "browser");

export async function openChrome() {
  mkdirSync(PROFILE, { recursive: true });
  const ctx = await chromium.launchPersistentContext(PROFILE, {
    channel: "chrome",
    headless: false,
    viewport: null,
    locale: "en-GB",
    timezoneId: "Europe/London",
    args: ["--start-maximized"],
  });
  const page = ctx.pages()[0] ?? (await ctx.newPage());
  return { ctx, page };
}

/** Save what the page looks like now: a screenshot and its accessibility tree (the buttons, fields and labels). */
export async function snap(page, name) {
  mkdirSync(LOGS, { recursive: true });
  const stamp = new Date().toISOString().slice(11, 19).replace(/:/g, "");
  const base = join(LOGS, `${stamp}-${name}`);
  await page.screenshot({ path: `${base}.png` }).catch(() => {});
  const tree = await page.locator("body").ariaSnapshot().catch((e) => `(no snapshot: ${e.message})`);
  writeFileSync(`${base}.txt`, `${page.url()}\n\n${tree}`);
  return base;
}

/** A human-ish pause. */
export const pause = (ms = 800) => new Promise((r) => setTimeout(r, ms + Math.random() * ms * 0.6));
