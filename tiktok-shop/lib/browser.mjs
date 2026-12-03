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

/** Which TikTok account this Chrome profile is logged in as ("" if none). Asks TikTok's own account endpoint,
    and falls back to where tiktok.com/profile sends you (your own @handle). */
export async function whoIsLoggedIn(page) {
  const fromApi = await page
    .evaluate(async () => {
      const r = await fetch("https://www.tiktok.com/passport/web/account/info/?aid=1988", { credentials: "include" });
      const j = await r.json();
      return j?.data?.username ?? "";
    })
    .catch(() => "");
  if (fromApi) return String(fromApi).toLowerCase();
  const before = page.url();
  await page.goto("https://www.tiktok.com/profile", { waitUntil: "domcontentloaded" }).catch(() => {});
  await pause(3000);
  const handle = /tiktok\.com\/@([\w.]+)/.exec(page.url())?.[1] ?? "";
  if (before && before !== "about:blank") await page.goto(before, { waitUntil: "domcontentloaded" }).catch(() => {});
  return handle.toLowerCase();
}

/** Stop unless the logged-in account is the one in config.json. */
export async function checkAccount(page, want) {
  const who = await whoIsLoggedIn(page);
  if (!want) throw new Error('Set "handle" in tiktok-shop/config.json first.');
  if (!who) throw new Error("Couldn't tell which TikTok account is logged in (or none is) - run: node tiktok-shop/shop.mjs login");
  if (who !== want.toLowerCase()) throw new Error(`Logged in as @${who}, not @${want}. Nothing was posted. Run login and switch accounts in that window.`);
  return who;
}
