import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ACCOUNT, HOME, config } from "./store.mjs";

/* The tool's own Chrome on Dan's Mac: an ordinary Chrome window (no
   automation flags) with its own profile in tiktok-shop/.chrome-profile, kept
   open between runs. Dan logs in to TikTok in it like any normal visit; the
   tool connects to that window when it has something to do, opens a tab, and
   closes only that tab. Every step can save a screenshot and the page's
   structure to out/browser/, so Claude can see what TikTok Studio is showing. */

const { chromium } = createRequire(import.meta.url)("playwright");
export const PROFILE = join(HOME, ".chrome-profile");
export const LOGS = join(HOME, "out", "browser");
// Each account's Chrome listens on its own port, so two can be open at once (config.json → chromePort for an account).
const PORT = config().chromePort ?? (ACCOUNT ? 9334 : 9333);
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

async function running() {
  try {
    return (await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok;
  } catch {
    return false;
  }
}

/** How many tabs the tool's Chrome has open. */
async function tabs() {
  try {
    return (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).filter((t) => t.type === "page").length;
  } catch {
    return 0;
  }
}

/** Open the tool's Chrome at a page, unless it's already open. Returns true if it started it. If Chrome is running but
    its window was closed (on a Mac it keeps running with no window, and then refuses connections with "Browser context
    management is not supported"), opens a window in it again. */
export async function startChrome(url = "https://www.tiktok.com/") {
  if (await running()) {
    if (!(await tabs())) {
      spawn(CHROME, [`--user-data-dir=${PROFILE}`, url], { detached: true, stdio: "ignore" }).unref();
      for (let i = 0; i < 40 && !(await tabs()); i++) await new Promise((r) => setTimeout(r, 250));
      await new Promise((r) => setTimeout(r, 1500));
    }
    return false;
  }
  mkdirSync(PROFILE, { recursive: true });
  spawn(CHROME, [`--user-data-dir=${PROFILE}`, `--remote-debugging-port=${PORT}`, "--no-first-run", "--no-default-browser-check", url], { detached: true, stdio: "ignore" }).unref();
  for (let i = 0; i < 60 && !(await running()); i++) await new Promise((r) => setTimeout(r, 250));
  if (!(await running())) throw new Error("The tool's Chrome didn't start. If an older window of it is still open, close it and try again.");
  return true;
}

/** A new tab in the tool's Chrome (starting it if needed). close() shuts that tab and leaves Chrome and the login as they were. */
export async function openChrome() {
  await startChrome();
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`);
  const ctx = browser.contexts()[0];
  const page = await ctx.newPage();
  const close = async () => {
    await page.close().catch(() => {});
    await browser.close().catch(() => {});
  };
  // Let go of Chrome but leave the tab open (a dry run, for a person to look at).
  const detach = async () => {
    await browser.close().catch(() => {});
  };
  return { ctx, page, close, detach };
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
  // TikTok's account check sometimes comes back empty for a moment (28 Dec: it stopped a night run while logged in).
  let who = "";
  for (let i = 0; i < 3 && !who; i++) {
    if (i) await pause(5000);
    who = await whoIsLoggedIn(page);
  }
  if (!want) throw new Error('Set "handle" in tiktok-shop/config.json first.');
  if (!who) throw new Error("Couldn't tell which TikTok account is logged in (or none is) - run: node tiktok-shop/shop.mjs login");
  if (who !== want.toLowerCase()) throw new Error(`Logged in as @${who}, not @${want}. Nothing was posted. Run login and switch accounts in that window.`);
  return who;
}

/** Close TikTok Studio's first-visit tips ("Got it", the guided tour's overlay) so they don't sit over the buttons. */
export async function dismissTips(page) {
  for (let i = 0; i < 5; i++) {
    const btn = page.getByRole("button", { name: /^(Got it|Skip|Close|Done)$/ });
    const overlay = page.locator(".react-joyride__overlay");
    if (!(await btn.count()) && !(await overlay.count())) return;
    if (await btn.count()) await btn.last().click({ force: true }).catch(() => {});
    else await page.keyboard.press("Escape").catch(() => {});
    await pause(700);
  }
}
