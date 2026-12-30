#!/usr/bin/env node
/* TikTok Shop slideshows, from the command line. See README.md.

   node tiktok-shop/shop.mjs <command> [options]

   find       UK TikTok Shop best-sellers (by video sales, with commission)
   add        add a product from the last find:     add 3   (its number in the list)
   watch      what the slideshow accounts we watch are posting, by product
   results    our own account's posts, by product, with what to do next
   list       our products and their sets
   templates  add template sets to a product:     templates <product> [--count 10]
   render     draw a product's sets as slides:    render <product> [--all | --sets a,b]
   posted     mark sets as posted:                posted <product> <set> [<set>…]
   prices     re-check every live product's price on TikTok Shop (do this the morning you post)
   report     the weekly report (last 7 days, by product and format):  report [--email] [--days 7]
   winners    our sets that broke out, and how many more versions of each to write:  winners [--days 14] [--min <views>] [--fresh] [--json]
              (a post counts from 3x our median views, at least 800; 5 more versions, 10 from 5k views)
   prune      drop products that had their chance:  prune [--posts 8] [--go]   (8+ posts over 2+ days, none over 3x our median)
   scene      the product in a real setting (in a hand, in a car, under the tree), from its photo, through Wivy:
              scene <product> [--count 3] [--setting "…"] [--model nano-banana]   scene --mood <name> --prompt "…" (a hook picture for moods/)
              (from the latest saved results/report run; --fresh reads the account again on Apify)
   nightly    the overnight run (02:30), for the Mac's scheduler: hide old price posts, then cover today and tomorrow
   cover      make sure today (and, from 20:00, tomorrow) has perDay posts: counts them on TikTok, schedules what's missing,
              retries, and emails if a day is still short. The scheduler runs it every hour; it does nothing when the days are full
   flash      the price lane, on sale days only (config.json flash.days): post one price set live now  [--go] [--force]
   hide       set price posts past their 48 hours to "Only me" in TikTok Studio  [--test "<caption>"]
   showcase   check every live product is in the TikTok showcase and take its price from there (on the Mac)
   login      open the tool's own Chrome window (its own profile) at TikTok's login - on the Mac
   whoami     which TikTok account that Chrome profile is logged in as
   probe      open a page in that Chrome and save a screenshot + its structure:  probe [url] [--wait 8]
   plan       write a day's plan from unposted sets:  plan 2026-12-04 [--per 20] [--from 12:00] [--to 23:30] (default: config.json window) [--products a,b]
   day        schedule a day's plan:  day <plan.json> [--go]   (plan: [{ "time": "2026-12-03 17:30", "product": "…", "set": "…" }])
   post       upload a set to TikTok Studio:  post <product> <set> [--schedule "2026-12-03 17:30"] [--go]
              (photos, caption, sound, showcase product, schedule; without --go it stops before the final button)
   clip       AI clips of a product from its photos, through Wivy (WIVY_API_KEY in .env):
              clip <product> [--count 2] [--model seedance-2.5] [--seconds 5] [--resolution 720p] [--photo 1] [--prompt "…"]
              clip --models  (what Wivy offers)   clip --schema seedance-2.5  (a model's image-to-video fields)
              Video accounts (postAs: video) then use the product's clips, in turn, as the middle shot of each video.
*/

import { join } from "node:path";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { ROOT, HOME, ACCOUNT, ACCOUNT_FLAG, config, products, saveProducts, saveData, readData, today, memes, moods } from "./lib/store.mjs";
import { fromDataset, fromFile, profilePosts, runActor, topProducts } from "./lib/apify.mjs";

/** Where the data comes from: a saved file (--from), Apify dataset ids (--dataset a,b), or a fresh Apify run. */
const source = (fresh) => (opts.from ? Promise.resolve(fromFile(opts.from)) : opts.dataset ? Promise.all(list(opts.dataset).map(fromDataset)).then((x) => x.flat()) : fresh());
import { alreadyOnTikTok, expired, nextDay, perDayCounts, pickSets, slots, ukParts } from "./lib/cover.mjs";
import { accountSummary, foundRow, groupByProduct, k, postsFor, productFromFound, templateSets, toPost, topSounds, verdict } from "./lib/analyse.mjs";

// Each account's results runs are kept apart: data/results/<date>.json for the main one, <account>-<date>.json for others.
const resultsFile = () => `results/${ACCOUNT ? `${ACCOUNT}-` : ""}${today()}.json`;
const [cmd, ...rest] = process.argv.slice(2);
const opts = {};
const args = [];
for (let i = 0; i < rest.length; i++) {
  if (rest[i].startsWith("--")) {
    const key = rest[i].slice(2);
    opts[key] = rest[i + 1] && !rest[i + 1].startsWith("--") ? rest[++i] : true;
  } else args.push(rest[i]);
}
/** A Mac notification (does nothing elsewhere). */
function notify(text) {
  if (process.platform !== "darwin") return;
  spawnSync("osascript", ["-e", `display notification ${JSON.stringify(text.slice(0, 200))} with title "TikTok Shop"`]);
}

/** Email through Apify's free Send Email actor, to REPORT_EMAIL in tiktok-shop/.env (kept out of git; skipped if it isn't set).
    If it can't be sent (Apify's monthly limit, no internet) it's kept, a Mac notification says so, and later runs send it. */
async function sendEmail(subject, text, html) {
  const to = process.env.REPORT_EMAIL || config().reportEmail;
  if (!to) return console.log("(No REPORT_EMAIL in tiktok-shop/.env - not emailed.)");
  try {
    await runActor("apify/send-mail", { to, subject, text, ...(html ? { html } : {}) }, 120);
    console.log(`Emailed ${to}.`);
  } catch (e) {
    const kept = readOut("unsent.json", []);
    writeOut("unsent.json", [...kept, { subject, text, html, at: new Date().toISOString() }].slice(-10));
    console.log(`Couldn't email "${subject}" (${e.message.slice(0, 150)}) - kept, to send later.`);
    notify(`Couldn't send an email, will retry: ${subject}`);
  }
}

/** Send the emails that couldn't go earlier. */
async function sendKept() {
  const kept = readOut("unsent.json", []);
  if (!kept.length) return;
  writeOut("unsent.json", []);
  for (const m of kept) await sendEmail(m.subject, m.text, m.html);
}

// Small run-state files in out/ (not in git).
const readOut = (name, fallback) => {
  try {
    return JSON.parse(readFileSync(join(HOME, "out", name), "utf8"));
  } catch {
    return fallback;
  }
};
const writeOut = (name, data) => {
  mkdirSync(join(HOME, "out"), { recursive: true });
  writeFileSync(join(HOME, "out", name), JSON.stringify(data, null, 2) + "\n");
};

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Stop the Mac falling asleep while this runs (on battery it naps after a minute, which broke the runs of 15 and 16 Dec 2026).
    A closed lid on battery still sleeps: `cover` catches up when it's next awake. */
function keepAwake() {
  if (process.platform === "darwin") spawn("/usr/bin/caffeinate", ["-ims", "-w", String(process.pid)], { detached: true, stdio: "ignore" }).unref();
}

/** Only one posting run at a time. Returns a function that lets go, or null if another run has it. */
function takeLock() {
  const file = join(HOME, "out", "posting.lock");
  mkdirSync(join(HOME, "out"), { recursive: true });
  const me = JSON.stringify({ pid: process.pid, at: Date.now() });
  for (let i = 0; i < 2; i++) {
    try {
      writeFileSync(file, me, { flag: "wx" });
      return () => rmSync(file, { force: true });
    } catch (e) {
      if (e.code !== "EEXIST") throw e;
      let held = {};
      try {
        held = JSON.parse(readFileSync(file, "utf8"));
      } catch {}
      // Still running? (Process numbers get reused, so check it's really this tool.)
      const running = held.pid && /shop\.mjs/.test(spawnSync("ps", ["-p", String(held.pid), "-o", "command="], { encoding: "utf8" }).stdout ?? "");
      if (running && Date.now() - held.at < 5 * 3600e3) return null;
      if (running) {
        console.log("The last posting run has been going for over 5 hours: stopping it.");
        process.kill(held.pid);
      }
      rmSync(file, { force: true });
    }
  }
  return null;
}

/** Try something a few times: pages fail to load when the Mac has only just woken. A login problem isn't retried. */
async function tries(what, fn) {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (i >= 3 || NEEDS_DAN.test(e.message)) throw e;
      console.log(`${what} failed (${e.message.split("\n")[0]}), trying again…`);
      await wait(30_000 * i);
    }
  }
}
const NEEDS_DAN = /which TikTok account is logged in|^Logged in as @/;

/** "YYYY-MM-DD HH:MM" in UK time, `ms` from now (plan times are written this way, so they compare as text). */
function londonStamp(ms = 0) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(Date.now() + ms))
      .map((x) => [x.type, x.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
}

const list = (v) => (typeof v === "string" ? v.split(",").map((x) => x.trim()).filter(Boolean) : []);
const pad = (s, n) => String(s).slice(0, n).padEnd(n);
/** Views a post needs to count as a winner: 3x our median, and at least 800. */
const winnerBar = (posts) => {
  const v = posts.map((p) => p.views).sort((a, b) => a - b);
  return Math.max(800, Math.round(3 * (v.length ? v[Math.floor(v.length / 2)] : 0)));
};
const findProduct = (id) => {
  const all = products();
  const p = all.find((x) => x.id === id);
  if (!p) throw new Error(`No product "${id}". Products: ${all.map((x) => x.id).join(", ") || "(none)"}`);
  return { all, p };
};

/** Schedule these posts ([{ time, product, set }]) one at a time, stopping at the first real problem:
    { done, error, failed } - how many went, and what stopped it on which set. */
async function scheduleItems(plan, { go }) {
  const { postSet } = await import("./lib/post.mjs");
  let done = 0;
  let gone = 0;
  for (const [i, item] of plan.entries()) {
    const { all, p } = findProduct(item.product);
    const at = `(${i + 1}/${plan.length}) ${p.id} / ${item.set}`;
    const set = p.sets.find((s) => s.id === item.set);
    if (!set) throw new Error(`No set ${item.set} on ${p.id}.`);
    if (p.inShowcase === false) {
      console.log(`${at}: skipped (not available).`);
      continue;
    }
    if (set.posted) {
      console.log(`${at}: already posted, skipping.`);
      continue;
    }
    // TikTok schedules 15+ minutes ahead: a slot that's too close (a late or re-run) is skipped.
    if (item.time < londonStamp(20 * 60e3)) {
      console.log(`${at}: ${item.time} is too soon or past, skipping.`);
      continue;
    }
    console.log(`${at} for ${item.time}…`);
    let ok = false;
    try {
      ok = await postSet(p, set, { schedule: item.time, go });
    } catch (error) {
      // A product that's left the showcase or sold out is left out until the next showcase check; anything else stops here.
      if (!/isn't in your showcase|is unavailable in your showcase/.test(error.message)) return { done, gone, error, failed: set.id };
      console.log(`  skipped: ${error.message}`);
      p.inShowcase = false;
      p.soldOut = /is unavailable/.test(error.message);
      saveProducts(all);
      gone++;
      continue;
    }
    if (!go) {
      console.log("Dry run: stopped after the first one. Check it in the tool's Chrome, then run again with --go.");
      return { done, gone };
    }
    if (ok) {
      set.posted = new Date().toISOString();
      saveProducts(all);
      done++;
    }
    // A person's pace between posts.
    if (i < plan.length - 1) await wait(40_000 + Math.random() * 50_000);
  }
  return { done, gone };
}

/** Get each of these days up to perDay posts. TikTok's own list says how many a day has, so a run that died halfway is
    picked up where it stopped and nothing goes out twice. After a problem it looks again and carries on; three problems
    in a row with nothing scheduled in between stop it, and the next hourly `cover` tries again. Days still short are emailed, once. */
async function coverDays(days, { dry = false, alert = true } = {}) {
  const { studioPosts } = await import("./lib/studio.mjs");
  const { captionOf } = await import("./lib/render.mjs");
  const per = config().perDay;
  const [winFrom, winTo] = config().window ?? ["08:00", "21:30"];
  const why = {}; // day -> why it can't be filled now
  const tripped = {}; // set id -> times it failed this run
  const counts = {};
  let posts = [];
  const look = async () => {
    posts = await tries("Reading TikTok's Posts list", () => studioPosts({ days: 2 }));
    const all = products();
    const found = dry ? [] : alreadyOnTikTok(all, posts, captionOf);
    for (const s of found) s.posted = new Date().toISOString();
    if (found.length) {
      saveProducts(all);
      console.log(`On TikTok already, now marked posted: ${found.map((s) => s.id).join(", ")}`);
    }
    const seen = perDayCounts(posts);
    const before = readOut("cover.json", {});
    const keep = Object.fromEntries(Object.entries(before.counts ?? {}).filter(([d]) => d >= nextDay(days[0], -14)));
    writeOut("cover.json", { ...before, at: new Date().toISOString(), counts: { ...keep, ...Object.fromEntries(days.map((d) => [d, seen[d] ?? 0])) } });
    return seen;
  };
  let stopped = "";
  let waitingAdded = 0; // scheduled this run but maybe not in the list yet
  const full = new Set(); // days held back only by TikTok's queue limit
  try {
    Object.assign(counts, await look());
    console.log(`On TikTok: ${days.map((d) => `${d}: ${counts[d] ?? 0} of ${per}`).join(", ")}`);
    if (days.every((d) => (counts[d] ?? 0) >= per)) return;
    console.log("\n== showcase");
    if (!dry) await tries("The showcase check", () => commands.showcase());
    let problems = 0;
    let filled = false;
    for (;;) {
      const day = days.find((d) => (counts[d] ?? 0) < per && !why[d]);
      if (!day) break;
      const need = per - (counts[day] ?? 0);
      const soonest = londonStamp(40 * 60e3);
      const from = `${day} ${winFrom}` > soonest ? winFrom : soonest.slice(0, 10) === day ? soonest.slice(11) : "24:00";
      const times = slots({ need, from, to: winTo, taken: posts.map((p) => ukParts(p.at)).filter((x) => x.day === day).map((x) => x.time) });
      if (!times.length) {
        why[day] = "there's no time left in the day";
        continue;
      }
      // TikTok holds at most ~50 scheduled posts at once and quietly refuses the 51st (21 Dec 2026: 30 for the day + 20 for
      // tomorrow, then "didn't confirm"). Schedule only what fits; the hourly cover adds the rest once today's start going out.
      const room = (config().maxWaiting ?? 49) - posts.filter((p) => p.scheduled).length - waitingAdded;
      if (room <= 0) {
        why[day] = "TikTok's queue of waiting posts is full; the rest go on from 16:00 as today's posts go out";
        full.add(day);
        continue;
      }
      times.splice(room);
      const skip = new Set(Object.keys(tripped).filter((id) => tripped[id] >= 2));
      const picks = pickSets(products(), times.length, day, skip);
      if (picks.length < times.length && !filled && !dry) {
        filled = true;
        if (writeFillers(times.length - picks.length)) continue;
      }
      if (!picks.length) {
        why[day] = "there are no slideshows left to post";
        continue;
      }
      const items = picks.map((x, i) => ({ time: `${day} ${times[i]}`, ...x }));
      console.log(`\n== ${day}: ${counts[day] ?? 0} of ${per}, scheduling ${items.length} more`);
      items.forEach((x) => console.log(`${x.time.slice(11)}  ${pad(x.product, 42)}${x.set}`));
      if (dry) {
        counts[day] = per;
        continue;
      }
      for (const id of new Set(items.map((x) => x.product))) {
        args.length = 0;
        args.push(id);
        opts.sets = items.filter((x) => x.product === id).map((x) => x.set).join(",");
        await commands.render();
      }
      const planFile = join(HOME, "plans", `${day}.json`);
      const earlier = existsSync(planFile) ? JSON.parse(readFileSync(planFile, "utf8")) : [];
      const used = new Set(products().flatMap((p) => (p.sets ?? []).filter((s) => s.posted).map((s) => s.id)));
      mkdirSync(join(HOME, "plans"), { recursive: true });
      writeFileSync(planFile, JSON.stringify([...earlier.filter((x) => used.has(x.set)), ...items], null, 2) + "\n");

      const { done, gone, error, failed } = await scheduleItems(items, { go: true });
      console.log(`Scheduled ${done} of ${items.length}.`);
      const atLeast = (counts[day] ?? 0) + done;
      waitingAdded += done;
      if (done) problems = 0;
      if (error) {
        problems++;
        tripped[failed] = (tripped[failed] ?? 0) + 1;
        console.log(`Problem on ${failed}: ${error.message}`);
        if (problems >= 3 || NEEDS_DAN.test(error.message)) throw error;
      } else if (!done && !gone) {
        why[day] = "the posts left couldn't be scheduled";
      }
      await wait(error ? 30_000 * problems : 10_000);
      // A post can take a moment to show in the list: never count fewer than we just scheduled.
      Object.assign(counts, await look());
      counts[day] = Math.max(counts[day] ?? 0, atLeast);
      waitingAdded = 0;
    }
  } catch (e) {
    stopped = e.message;
    console.error(`Stopped: ${e.message}`);
  }
  // A day held back only by TikTok's queue limit isn't a problem yet: it fills the next night. Today short is always one.
  const short = days.filter((d) => (counts[d] ?? 0) < per && !(full.has(d) && d !== days[0] && !stopped));
  if (dry) return;
  if (!short.length && full.size) return notify(`${days.map((d) => `${d.slice(8)}/${d.slice(5, 7)}: ${counts[d] ?? 0}`).join(", ")} posts scheduled; the rest of tomorrow's go on next night (TikTok's queue is full).`);
  if (!short.length) return notify(`${days.map((d) => `${d.slice(8)}/${d.slice(5, 7)}: ${counts[d]}`).join(", ")} posts scheduled.`);
  process.exitCode = 1;
  // The early night tries stay quiet: a later one may still fill the day. Only the last one (06:10) or a manual run emails.
  if (!alert) return console.log(`Short: ${short.map((d) => `${d} ${counts[d] ?? 0} of ${per}`).join(", ")} - the next night try carries on.`);
  const told = readOut("cover.json", {});
  const key = `${short.join("+")}${NEEDS_DAN.test(stopped) ? " login" : ""}`;
  if (told.alerted !== key) {
    const known = Object.keys(counts).length > 0;
    const lines = short.map((d) => `${d}: ${known ? `${counts[d] ?? 0} of ${per} posts` : "couldn't count the posts"}${why[d] ? ` - ${why[d]}` : ""}`);
    const login = NEEDS_DAN.test(stopped);
    const text = [
      "Short of posts:",
      ...lines,
      ...(stopped ? ["", `What stopped it: ${stopped.split("\n")[0]}`] : []),
      "",
      login
        ? "TikTok needs you to log in: open the tool's Chrome window on the Mac and log in as the shop account. It carries on by itself within the hour."
        : "The night tries (02:00 to 06:10) couldn't fill it, and nothing runs in the day so the Mac isn't interrupted. To fill it now, ask Claude in the TikTok Shop project to run the catch-up (or run: node tiktok-shop/shop.mjs cover). If TikTok is showing a verification in the tool's Chrome window, do that first.",
    ].join("\n");
    notify(`Short of posts: ${lines.join("; ")}`);
    await sendEmail(`TikTok Shop: short of posts (${lines[0]})`, text);
    writeOut("cover.json", { ...readOut("cover.json", {}), alerted: key });
  }
  process.exitCode = 1;
}

/** Nothing left to post: write simple meme sets so the day isn't empty, and save them in git like the 01:00 top-up does.
    Left alone if someone else is part-way through editing products.json. Returns how many it wrote. */
function writeFillers(n) {
  const git = (...a) => spawnSync("git", ["-C", HOME, ...a], { encoding: "utf8" });
  if (git("status", "--porcelain", "--", "products.json").stdout?.trim()) return 0;
  const all = products();
  const live = all.filter((p) => p.status !== "dropped" && p.inShowcase === true && p.photos?.length);
  let wrote = 0;
  for (let i = 0; i < live.length && wrote < n; i++) {
    const p = live[i];
    const have = new Set((p.sets ?? []).map((s) => s.meme));
    const share = Math.ceil((n - wrote) / (live.length - i));
    const sets = templateSets(p, 14, { evergreen: true }).filter((s) => !have.has(s.meme) && have.add(s.meme)).slice(0, share);
    p.sets = [...(p.sets ?? []), ...sets];
    wrote += sets.length;
  }
  if (!wrote) return 0;
  saveProducts(all, { edit: true });
  git("commit", "-m", `tiktok-shop: ${wrote} filler sets (stock had run out)`, "--", "products.json");
  console.log(`Out of slideshows: wrote ${wrote} simple ones.`);
  notify(`Ran out of slideshows: wrote ${wrote} simple ones to fill the gap.`);
  return wrote;
}

const commands = {
  async find() {
    const cfg = config();
    const period = { 1: "lastDay", 7: "last7Day", 30: "last30Day" }[opts.period] ?? cfg.period;
    const sortBy = { video: "videoRevenue", all: "revenue", growth: "revenueGrowth", commission: "commissionRate", units: "unitsSold" }[opts.sort] ?? cfg.sortBy;
    const keywords = opts.words ? list(opts.words) : cfg.keywords;
    const items = await source(() => topProducts({ keywords, period, sortBy }));
    const rows = items.filter((i) => i.type === "product" || (!i.type && i.title)).map(foundRow);
    const notes = items.filter((i) => i.type === "notice").map((i) => i.notice);
    saveData(`finds/${today()}.json`, { at: new Date().toISOString(), period, sortBy, keywords, rows });
    const have = new Set(products().map((p) => p.url));
    console.log(`UK TikTok Shop, ${period}, by ${sortBy}${keywords.length ? `, for: ${keywords.join(", ")}` : ""} (sales in US$, estimated)\n`);
    console.log(`${pad("#", 4)}${pad("video sales", 12)}${pad("sold", 8)}${pad("price", 8)}${pad("comm.", 7)}${pad("to creators", 12)}${pad("growth", 8)}product`);
    rows.forEach((r, i) =>
      console.log(
        `${pad(i + 1, 4)}${pad("$" + k(r.videoRevenue), 12)}${pad(k(r.units), 8)}${pad("$" + r.price.toFixed(0), 8)}${pad(r.commission ? r.commission + "%" : "none", 7)}${pad("$" + k(r.paidToCreators), 12)}${pad((r.growth >= 0 ? "+" : "") + Math.round(r.growth) + "%", 8)}${have.has(r.url) ? "✓ " : ""}${r.title.slice(0, 90)}`,
      ),
    );
    notes.forEach((n) => console.log(`\n${n}`));
    console.log(`\nAdd one with: node tiktok-shop/shop.mjs add <#>`);
  },

  async add() {
    const last = readData(`finds/${opts.date ?? today()}.json`);
    if (!last) throw new Error("Run find first (today), or pass --date YYYY-MM-DD.");
    const all = products();
    for (const n of args) {
      const row = last.rows[Number(n) - 1];
      if (!row) throw new Error(`No row ${n} in the last find.`);
      if (all.some((p) => p.url === row.url)) {
        console.log(`Already have: ${row.title.slice(0, 60)}`);
        continue;
      }
      const p = productFromFound(row);
      while (all.some((x) => x.id === p.id)) p.id += "-2";
      all.push(p);
      console.log(`Added ${p.id}: ${p.brand} / ${p.name}\n  Next: screenshot its shop page in the TikTok app -> tiktok-shop/assets/${p.id}/screenshot.jpg, product shots -> assets/${p.id}/photo-1.jpg…`);
    }
    saveProducts(all, { edit: true });
  },

  async watch() {
    const cfg = config();
    const handles = opts.handles ? list(opts.handles) : cfg.watch;
    const items = await source(() => profilePosts(handles, Number(opts.per ?? 60)));
    const posts = items.filter((i) => !i.error && i.webVideoUrl).map(toPost);
    saveData(`watch/${today()}.json`, { at: new Date().toISOString(), handles, posts });
    for (const h of [...new Set(posts.map((p) => p.handle))]) {
      const s = accountSummary(posts.filter((p) => p.handle === h));
      console.log(`@${h}: ${s.posts} posts, ${s.perDay.toFixed(0)}/day, ${s.shopSlideshows} shop slideshows, ${s.ads} marked as ads, usually ${k(s.median)} views, ${s.breakouts} breakouts`);
    }
    console.log(`\nProducts by best post (shop posts only):`);
    for (const g of groupByProduct(posts.filter((p) => p.shopLink)).slice(0, Number(opts.top ?? 25)))
      console.log(`${pad(k(g.best.views), 8)}${pad(`${g.posts.length} posts`, 10)}${pad(`usually ${k(g.median)}`, 15)}${pad(g.hits ? `${g.hits} hits` : "", 8)}${g.tags.length ? "#" + g.tags.join(" #") : "(no product hashtags)"}  ${g.best.url}`);
    const sounds = topSounds(posts).slice(0, 12);
    if (sounds.length) {
      console.log(`\nNamed sounds (best post first):`);
      sounds.forEach((s) => console.log(`  ${pad(k(s.best), 8)}${s.uses}x  ${s.name}`));
    }
    if (opts.slides) {
      // The slides of the biggest posts, to look at how they're made.
      const dir = join(ROOT, "data/watch", today());
      mkdirSync(dir, { recursive: true });
      const top = posts.filter((p) => p.slides.length).sort((a, b) => b.views - a.views).slice(0, Number(opts.slides) || 5);
      for (const [i, p] of top.entries())
        for (const [j, src] of p.slides.entries()) {
          const r = await fetch(src).catch(() => null);
          if (r?.ok) writeFileSync(join(dir, `${String(i + 1).padStart(2, "0")}-${p.handle}-${k(p.views)}-${j + 1}.jpg`), Buffer.from(await r.arrayBuffer()));
        }
      console.log(`\nSlides of the top ${top.length} saved in tiktok-shop/data/watch/${today()}/`);
    }
  },

  async results() {
    const handle = (opts.handle ?? config().handle).replace(/^@/, "");
    if (!handle && !opts.from && !opts.dataset) throw new Error("Set handle in tiktok-shop/config.json (or pass --handle).");
    const items = await source(() => profilePosts([handle], Number(opts.per ?? 100)));
    const posts = items.filter((i) => !i.error && i.webVideoUrl).map(toPost);
    saveData(resultsFile(), { at: new Date().toISOString(), handle, posts });
    const day = new Date().toDateString();
    console.log(`@${handle}: ${posts.length} posts read, ${posts.filter((p) => new Date(p.postedAt).toDateString() === day).length} today (target ${config().perDay}), ${k(posts.reduce((t, p) => t + p.views, 0))} views\n`);
    const matched = new Set();
    for (const p of products()) {
      const mine = postsFor(p, posts);
      mine.forEach((x) => matched.add(x.url));
      console.log(`${pad(p.id, 32)}${pad(p.status, 9)}${verdict(mine)}`);
    }
    const other = groupByProduct(posts.filter((p) => p.shopLink && !matched.has(p.url)));
    if (other.length) {
      console.log(`\nShop posts not matched to a product (check its hashtags):`);
      other.slice(0, 15).forEach((g) => console.log(`  ${pad(k(g.best.views), 8)}${g.posts.length} posts  #${g.tags.join(" #")}`));
    }
  },

  async list() {
    const res = readData(resultsFile());
    for (const p of products()) {
      const sets = p.sets ?? [];
      const ready = [!p.photos?.length && "photos", p.screenshot && !p.priceSpot && "priceSpot"].filter(Boolean);
      console.log(
        `${pad(p.id, 32)}${pad(p.status, 9)}${pad(`${sets.length} sets, ${sets.filter((s) => !s.rendered).length} new, ${sets.filter((s) => s.posted).length} posted`, 34)}${ready.length ? `needs ${ready.join(", ")}` : p.screenshot ? "ready" : "ready (price slide; no screenshot yet)"}${res ? `  | ${verdict(postsFor(p, res.posts))}` : ""}`,
      );
    }
    // Every set must carry its product's hashtags, or results can't match the posts back to it.
    for (const p of products().filter((x) => x.status !== "dropped"))
      for (const s of p.sets ?? []) {
        const missing = (p.hashtags ?? []).filter((h) => !(s.hashtags ?? []).includes(h));
        if (missing.length) console.log(`  ! ${p.id} set ${s.id} is missing #${missing.join(" #")}`);
      }
    const live = products().filter((x) => x.status !== "dropped" && x.inShowcase !== false).length;
    const target = config().productTarget ?? 60;
    console.log(`\n${memes().length} memes in tiktok-shop/memes/, ${moods().length} hook pictures in tiktok-shop/moods/`);
    console.log(`${live} live products (target ${target})${live < target ? `: find ${target - live} more` : ""}`);
  },

  async templates() {
    const { all, p } = findProduct(args[0]);
    const sets = templateSets(p, Number(opts.count ?? 10));
    p.sets = [...(p.sets ?? []), ...sets];
    saveProducts(all, { edit: true });
    console.log(`Added ${sets.length} template sets to ${p.id}.`);
  },

  async render() {
    const { renderSets } = await import("./lib/render.mjs");
    const { all, p } = findProduct(args[0]);
    const pickSets = opts.sets ? list(opts.sets) : null;
    const sets = (p.sets ?? []).filter((s) => (pickSets ? pickSets.includes(s.id) : opts.all || !s.rendered));
    if (!sets.length) throw new Error(`Nothing to render for ${p.id} (all its sets are rendered - use --all, or add sets).`);
    // Prices move daily (they all jumped back after Cyber Monday): slides that show one need a fresh check.
    const { pricesOnSlides } = await import("./lib/render.mjs");
    const showsPrice = JSON.stringify(sets).includes("£") || (pricesOnSlides() && (JSON.stringify(sets).includes("{price}") || sets.some((x) => (x.format ?? "meme") === "meme" && !p.screenshot)));
    const fresh = p.priceCheckedAt && Date.now() - Date.parse(p.priceCheckedAt) < 24 * 3600e3;
    if (showsPrice && !fresh && !opts.force) throw new Error(`${p.id}'s price hasn't been checked in the last 24 hours. Run: node tiktok-shop/shop.mjs prices  (or --force)`);
    const out = join(HOME, "out", `${today()}-${p.id}`);
    const { zipPath, sheetPath } = await renderSets(p, sets, out);
    const when = new Date().toISOString();
    for (const s of p.sets) if (sets.some((x) => x.id === s.id)) s.rendered = when;
    saveProducts(all);
    console.log(`Rendered ${sets.length} sets of ${p.id}:\n  ${out}\n  zip: ${zipPath}\n  preview: ${sheetPath}`);
  },

  async prices() {
    const all = products();
    const only = opts.products ? list(opts.products) : null;
    const live = all.filter((p) => p.status !== "dropped" && /\/pdp\/(\d+)/.test(p.url) && (!only || only.includes(p.id)));
    const ids = live.map((p) => /\/pdp\/(\d+)/.exec(p.url)[1]);
    const read = (list) => runActor("harshmaur/tiktok-shop-scraper", { startUrls: list, market: "gb", scrapeProductDetails: true }, 240);
    const items = await source(() => read(ids));
    // The scraper sometimes drops a product from a batch: ask for those one at a time.
    if (!opts.from && !opts.dataset)
      for (const id of ids.filter((id) => !items.some((x) => String(x.productId) === id && x.priceText)))
        items.push(...(await read([id]).catch(() => [])));
    const when = new Date().toISOString();
    for (const p of live) {
      const id = /\/pdp\/(\d+)/.exec(p.url)[1];
      const i = items.find((x) => String(x.productId) === id);
      if (!i?.priceText) {
        console.log(`${pad(p.id, 32)}couldn't read the price - check it by hand`);
        continue;
      }
      const low = /£?([\d.]+)/.exec(i.priceText)?.[1];
      const price = i.priceText.includes("-") ? `from £${low}` : `£${low}`;
      const was = i.originalPrice && i.discountPercent > 0 ? `£${Number(i.originalPrice).toFixed(2)}` : "";
      const before = `${p.price}${p.wasPrice ? ` (was ${p.wasPrice})` : ""}`;
      p.price = price;
      p.wasPrice = was;
      if (!p.keepPriceLine) delete p.priceLine;
      p.priceCheckedAt = when;
      const now = `${price}${was ? ` (was ${was}, ${i.discountPercent}% off)` : ""}`;
      console.log(`${pad(p.id, 32)}${now}${before !== `${price}${was ? ` (was ${was})` : ""}` ? `   <- changed from ${before}` : ""}`);
    }
    saveProducts(all);
  },

  async report() {
    const { buildReport } = await import("./lib/report.mjs");
    const handle = config().handle;
    const days = Number(opts.days ?? 7);
    await sendKept();
    // TikTok's own list: how many posts went out each day, and the views too if Apify can't be used (its monthly limit).
    const { studioPosts, asReportPosts } = await import("./lib/studio.mjs");
    const studio = config().perDay ? await tries("Reading TikTok's Posts list", () => studioPosts({ days: days + 1 })).catch((e) => console.log(`(Couldn't count posts per day: ${e.message})`)) : null;
    let posts;
    try {
      const items = await source(() => profilePosts([handle], Number(opts.per ?? Math.max(100, (config().perDay || 0) * days + 20))));
      posts = items.filter((i) => !i.error && i.webVideoUrl).map(toPost);
      if (!posts.length) throw new Error("Apify found no posts.");
    } catch (e) {
      if (!studio) throw e;
      console.log(`(Apify didn't answer, so this is from TikTok Studio: ${e.message.slice(0, 150)})`);
      posts = asReportPosts(studio, handle);
    }
    saveData(resultsFile(), { at: new Date().toISOString(), handle, posts });
    const { day: now } = ukParts(Date.now());
    const seen = studio ? perDayCounts(studio) : null;
    // The last 7 full days, then today and tomorrow as they're scheduled now.
    const daily = seen && { target: config().perDay, rows: Array.from({ length: days + 2 }, (_, i) => nextDay(now, i - days)).map((d) => ({ day: d, n: seen[d] ?? 0, when: d < now ? "" : d === now ? "today" : "tomorrow" })) };
    const r = buildReport({ handle, posts, products: products(), days, daily });
    mkdirSync(join(HOME, "out", "reports"), { recursive: true });
    const file = join(HOME, "out", "reports", `${today()}.html`);
    writeFileSync(file, r.html);
    console.log(r.text + `\n\nSaved: ${file}`);
    if (opts.email) await sendEmail(r.subject, r.text, r.html);
  },

  async winners() {
    // Remake what works (@trenton.giles17: one viral post turned into 10): each set that broke out gets new versions
    // with the same product and format and a new hook. A version carries "variantOf": "<set id>".
    const { readdirSync } = await import("node:fs");
    const { matchPosts, formatOf } = await import("./lib/report.mjs");
    const handle = config().handle;
    let posts;
    if (opts.fresh || opts.from || opts.dataset) {
      const items = await source(() => profilePosts([handle], Number(opts.per ?? 100)));
      posts = items.filter((i) => !i.error && i.webVideoUrl).map(toPost);
      saveData(resultsFile(), { at: new Date().toISOString(), handle, posts });
    } else {
      const prefix = ACCOUNT ? `${ACCOUNT}-` : "";
      let files = [];
      try {
        files = readdirSync(join(HOME, "data", "results")).filter((f) => (ACCOUNT ? f.startsWith(prefix) : /^\d{4}-/.test(f))).sort();
      } catch {}
      if (!files.length) throw new Error("No saved results yet: run `results` or `report` first, or pass --fresh.");
      posts = readData(`results/${files.at(-1)}`).posts;
      console.log(`From data/results/${files.at(-1)}`);
    }
    const days = Number(opts.days ?? 14);
    const since = Date.now() - days * 864e5;
    const recent = posts.filter((p) => Date.parse(p.postedAt) >= since);
    // A winner is anything well above our own usual: 3x the median post (at least 800 views), so the remakes start at
    // the first sign of life instead of waiting for a 3k post that may never come (Taro: double down straight away).
    const min = Number(opts.min ?? winnerBar(recent));
    console.log(`Winner bar: ${k(min)} views (${opts.min ? "--min" : `3x the median of ${recent.length} posts, at least 800`})`);
    const all = products();
    const rows = matchPosts(recent, all).filter((r) => r.set && r.post.views >= min);
    // A version that broke out counts for the set it came from.
    const rootOf = (product, set) => (set.variantOf ? (product.sets.find((s) => s.id === set.variantOf) ?? set) : set);
    const best = new Map();
    for (const r of rows) {
      const root = rootOf(r.product, r.set);
      const key = `${r.product.id}/${root.id}`;
      if (!best.has(key) || best.get(key).post.views < r.post.views) best.set(key, { ...r, set: root, hit: r.set });
    }
    const out = [...best.values()]
      .sort((a, b) => b.post.views - a.post.views)
      .map((r) => {
        const written = r.product.sets.filter((s) => s.variantOf === r.set.id);
        const target = r.post.views >= 5_000 ? 10 : 5;
        return {
          product: r.product.id,
          set: r.set.id,
          format: formatOf(r.set),
          views: r.post.views,
          url: r.post.url,
          versions: written.length,
          unposted: written.filter((s) => !s.posted).length,
          writeMore: Math.max(0, target - written.length),
          original: r.set,
        };
      });
    if (opts.json) return console.log(JSON.stringify(out, null, 2));
    if (!out.length) return console.log(`No set over ${k(min)} views in the last ${days} days.`);
    for (const w of out)
      console.log(`${k(w.views).padStart(6)}  ${w.product} / ${w.set} (${w.format})  ${w.versions} versions so far -> write ${w.writeMore} more   ${w.url}`);
    console.log(`\nWrite each new version as a copy of the set with "variantOf": "<set id>", the same product, format and look, and a new hook/first line (and new captions). \`winners --json\` prints the original sets.`);
  },

  async nightly() {
    const letGo = takeLock();
    if (!letGo) return console.log("Another posting run is going - leaving it to that one.");
    keepAwake();
    try {
      await sendKept();
      console.log("\n== hide");
      // Price posts past their 48 hours go to "Only me" first; if that fails it says so but the night carries on.
      await commands.hide().catch(async (e) => {
        notify(`Couldn't hide price posts: ${e.message}`);
        await sendEmail("TikTok Shop: price posts to hide", `Couldn't set price posts to Only me: ${e.message}`);
      });
      if (!config().perDay) return console.log("perDay is 0 (paused) - nothing to schedule.");
      // Today, if it's short, then tomorrow: a day's posts are always in TikTok the night before, so one bad night costs nothing.
      const today = ukParts(Date.now()).day;
      // Today only: its posts go out 12:00-23:30 and nothing is queued at 02:00, so all 30 fit under TikTok's ~50 limit.
      // The 03:10-06:10 cover runs retry if this falls short; nothing runs in the day (Dan, 28 Dec).
      await coverDays([today], { alert: false });
      const left = pickSets(products(), Infinity, nextDay(today)).length;
      if (left < config().perDay * 2) {
        const msg = `Running low on posts: ${left} unposted sets left after tomorrow. The 01:00 top-up should write more; if this email comes two nights running, open Claude and ask for more sets.`;
        notify(msg);
        await sendEmail("TikTok Shop: running low on posts", msg);
      }
      const off = products().filter((x) => x.status !== "dropped" && x.inShowcase === false);
      const names = (list) => list.map((x) => `${x.brand} ${x.name}`.trim()).join(", ");
      const missing = off.filter((x) => !x.soldOut);
      const soldOut = off.filter((x) => x.soldOut);
      if (missing.length || soldOut.length) notify(`${missing.length ? `Add to your showcase: ${names(missing)}. ` : ""}${soldOut.length ? `Sold out, left out: ${names(soldOut)}.` : ""}`);
    } finally {
      letGo();
    }
  },

  async cover() {
    const per = config().perDay;
    if (!per) return console.log("perDay is 0 (paused) - nothing to do.");
    const now = ukParts(Date.now());
    // Runs at night only (03:10-06:10), as retries after the 02:00 nightly; today only. --tomorrow adds tomorrow by hand.
    const days = opts.tomorrow ? [now.day, nextDay(now.day)] : [now.day];
    // The early tries stay quiet; the 06:10 one (the last) and any run by hand email if the day is still short.
    const alert = now.time >= "06:00" || now.time < "02:00";
    await sendKept();
    const seen = readOut("cover.json", {}).counts ?? {};
    if (!opts.check && days.every((d) => (seen[d] ?? 0) >= per)) return console.log(`${days.map((d) => `${d}: ${seen[d]}`).join(", ")} - all there.`);
    const letGo = takeLock();
    if (!letGo) return console.log("Another posting run is going - leaving it to that one.");
    keepAwake();
    try {
      await coverDays(days, { dry: Boolean(opts.dry), alert });
    } finally {
      letGo();
    }
  },

  async showcase() {
    const { readShowcase } = await import("./lib/showcase.mjs");
    const all = products();
    const live = all.filter((p) => p.status !== "dropped" && /\/pdp\/(\d+)/.test(p.url));
    const found = await readShowcase(live.map((p) => /\/pdp\/(\d+)/.exec(p.url)[1]));
    const when = new Date().toISOString();
    for (const p of live) {
      const row = found[/\/pdp\/(\d+)/.exec(p.url)[1]];
      // A sold-out product is still listed but shows "Unavailable" (stock 0): it can't be attached, so it's left out until it's back.
      p.soldOut = !!row && /\bUnavailable\b/i.test(row.text);
      p.inShowcase = !!row && !p.soldOut;
      if (!row) {
        // www.tiktok.com/view/product/<id> is in TikTok's app-link list, so on a phone it opens the product in the app.
        console.log(`${pad(p.id, 32)}NOT in the showcase - add it in the TikTok app: https://www.tiktok.com/view/product/${/\/pdp\/(\d+)/.exec(p.url)[1]}?region=GB`);
        continue;
      }
      if (p.soldOut) {
        console.log(`${pad(p.id, 32)}SOLD OUT (unavailable in the showcase) - left out until it's back`);
        continue;
      }
      // The showcase price is what buyers are charged: the slides use it. A "was" price is kept only if it's still higher.
      const price = `£${row.price}`;
      const keepWas = p.wasPrice && Number(p.wasPrice.replace(/[^\d.]/g, "")) > Number(row.price);
      const before = p.price;
      p.price = price;
      p.wasPrice = keepWas ? p.wasPrice : "";
      p.priceCheckedAt = when;
      console.log(`${pad(p.id, 32)}in showcase, ${price}${p.wasPrice ? ` (was ${p.wasPrice})` : ""}${before !== price ? `   <- was ${before} on the slides` : ""}`);
    }
    saveProducts(all);
  },

  async login() {
    const { startChrome } = await import("./lib/browser.mjs");
    const started = await startChrome("https://www.tiktok.com/login");
    console.log(
      `${started ? "Opened" : "Using"} the tool's Chrome window. Log in there as @${config().handle || "the shop account"} (scanning the QR code with the TikTok app is easiest), ` +
        `then leave that window open and run: node tiktok-shop/shop.mjs whoami${ACCOUNT_FLAG}`,
    );
  },

  async whoami() {
    const { openChrome, whoIsLoggedIn } = await import("./lib/browser.mjs");
    const { page, close } = await openChrome();
    await page.goto("https://www.tiktok.com/", { waitUntil: "domcontentloaded" });
    await new Promise((r) => setTimeout(r, 2500));
    const who = await whoIsLoggedIn(page);
    await close();
    const want = config().handle;
    console.log(who ? `Logged in as @${who}${want && who !== want.toLowerCase() ? `  - NOT @${want}: log out in that window and log in as @${want}` : want ? "  ✓" : ""}` : "Not logged in.");
  },

  async probe() {
    const { openChrome, snap, pause } = await import("./lib/browser.mjs");
    const { page, close } = await openChrome();
    await page.goto(args[0] ?? "https://www.tiktok.com/tiktokstudio/upload", { waitUntil: "domcontentloaded" });
    await pause(Number(opts.wait ?? 8) * 1000);
    console.log(`Saved: ${await snap(page, "probe")}.png / .txt`);
    if (!opts.stay) await close();
  },

  async post() {
    const { postSet } = await import("./lib/post.mjs");
    const { p } = findProduct(args[0]);
    const set = (p.sets ?? []).find((s) => s.id === args[1]);
    if (!set) throw new Error(`No set ${args[1]} on ${p.id}.`);
    const done = await postSet(p, set, { schedule: opts.schedule, go: Boolean(opts.go) });
    if (done) {
      const { all, p: fresh } = findProduct(args[0]);
      fresh.sets.find((s) => s.id === set.id).posted = new Date().toISOString();
      saveProducts(all);
    }
  },

  async plan() {
    const date = args[0];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? "")) throw new Error("Give the date: plan 2026-12-04");
    const per = Number(opts.per ?? config().perDay);
    // The posting window: config.json "window" (["12:00", "23:30"]: afternoons and evenings, when the accounts we learn
    // from post), unless --from / --to say otherwise.
    const [wf, wt] = config().window ?? ["08:00", "21:30"];
    const [fh, fm] = String(opts.from ?? wf).split(":").map(Number);
    const [th, tm] = String(opts.to ?? wt).split(":").map(Number);
    const only = opts.products ? list(opts.products) : null;
    // Round-robin across the live products, so no product or format bunches up.
    // Products the last showcase check didn't find are left out until they're added in the TikTok app.
    const all = products().filter((p) => p.status !== "dropped" && (!only || only.includes(p.id)));
    const missing = all.filter((p) => p.inShowcase === false);
    if (missing.length) console.log(`Not in your showcase (or sold out), so not planned: ${missing.map((p) => p.id).join(", ")}`);
    const live = all.filter((p) => p.inShowcase !== false);
    // Price sets (lane "flash") are never scheduled ahead: flash posts them live on sale days.
    // Sets past their date are left out: "until" (UK date), or a {daysToXmas} / {daysTo:…} countdown that has run out.
    const gone = (st) => expired(st, date);
    const stale = live.flatMap((p) => (p.sets ?? []).filter((st) => !st.posted && gone(st)).map((st) => `${p.id}/${st.id}`));
    if (stale.length) console.log(`Out of their dates, not planned today: ${stale.length} sets`);
    // Remakes of winners (variantOf) go first in each product's queue, and products with remakes go first in the round,
    // so a post that's taking off gets its follow-ups the next day. Then the scene-hook sets (quiet text styles,
    // comments, search, mood pictures: the Dec 2026 formats), then the rest in the order they were written.
    const sceneHook = (st) => Boolean(st.style) || (st.slides ?? []).some((x) => x.style || x.comments || x.search || String(x.image ?? "").startsWith("mood") || String(x.image ?? "").startsWith("scene"));
    const remake = (st) => (st.variantOf ? 0 : sceneHook(st) ? 1 : 2);
    const queues = live
      .map((p) => ({ p, sets: (p.sets ?? []).filter((st) => !st.posted && st.lane !== "flash" && !gone(st)).sort((a, b) => remake(a) - remake(b)) }))
      .sort((a, b) => Number(!a.sets[0]?.variantOf) - Number(!b.sets[0]?.variantOf));
    const picks = [];
    while (picks.length < per && queues.some((q) => q.sets.length))
      for (const q of queues) if (q.sets.length && picks.length < per) picks.push({ product: q.p.id, set: q.sets.shift().id });
    // Spread across the window in 5-minute steps, with a little jitter.
    const start = fh * 60 + fm;
    const end = th * 60 + tm;
    const gap = picks.length > 1 ? (end - start) / (picks.length - 1) : 0;
    const plan = picks.map((x, i) => {
      let m = Math.round((start + gap * i + (i && i < picks.length - 1 ? (Math.random() - 0.5) * Math.min(20, gap / 2) : 0)) / 5) * 5;
      m = Math.min(end, Math.max(start, m));
      return { time: `${date} ${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`, ...x };
    });
    const { writeFileSync, mkdirSync } = await import("node:fs");
    mkdirSync(join(HOME, "plans"), { recursive: true });
    writeFileSync(join(HOME, "plans", `${date}.json`), JSON.stringify(plan, null, 2) + "\n");
    plan.forEach((x) => console.log(`${x.time.slice(11)}  ${pad(x.product, 32)}${x.set}`));
    console.log(`\n${plan.length} posts -> tiktok-shop/plans/${date}.json${plan.length < per ? ` (only ${plan.length} unposted sets: write more)` : ""}`);
  },

  async day() {
    const plan = JSON.parse(readFileSync(args[0], "utf8"));
    const { done, error } = await scheduleItems(plan, { go: Boolean(opts.go) });
    if (error) throw error;
    if (opts.go) console.log(`Scheduled ${done} of ${plan.length}.`);
  },

  /** The price lane. On a sale day (config.json flash.days, UK date) post ONE price set live, now: only for a product
      with a real discount (flash.minDiscount %, default 15), its price read fresh from TikTok Shop and the showcase just
      before, and checked again against the showcase as it posts. At most flash.perDay a day. The scheduler runs it a
      few times a day; on other days it does nothing. Each goes to "Only me" after flash.hideAfterHours (hide). */
  async flash() {
    const f = config().flash ?? {};
    const londonDay = (d) => new Date(d).toLocaleDateString("en-CA", { timeZone: "Europe/London" });
    const day = londonDay(Date.now());
    if (!(f.days ?? []).includes(day) && !opts.force) return console.log(`${day} isn't a sale day (config.json flash.days) - nothing to do.`);
    const flashSets = (p) => (p.sets ?? []).filter((s) => s.lane === "flash");
    const doneToday = products().flatMap((p) => flashSets(p).filter((s) => s.posted && londonDay(s.posted) === day));
    if (doneToday.length >= (f.perDay ?? 3) && !opts.force) return console.log(`Already ${doneToday.length} price posts today (flash.perDay).`);
    const cands = products().filter((p) => p.status !== "dropped" && p.inShowcase !== false && flashSets(p).some((s) => !s.posted));
    if (!cands.length) return console.log("No unposted price sets (lane \"flash\") for live products.");
    // Fresh prices: the shop page (for the "was" price), then the showcase (what buyers pay, and whether it's in stock).
    opts.products = cands.map((p) => p.id).join(",");
    console.log("\n== prices");
    await commands.prices();
    console.log("\n== showcase");
    await commands.showcase();
    const num = (s) => Number(String(s ?? "").replace(/[^\d.]/g, "")) || 0;
    const off = (p) => (num(p.wasPrice) > num(p.price) && num(p.price) && !/^from/.test(p.price) ? Math.round((1 - num(p.price) / num(p.wasPrice)) * 100) : 0);
    const min = f.minDiscount ?? 15;
    const all = products();
    const ready = all
      .filter((p) => cands.some((c) => c.id === p.id) && p.inShowcase !== false && off(p) >= min)
      // The product with the fewest price posts today, then the biggest discount.
      .map((p) => ({ p, n: doneToday.filter((s) => flashSets(p).includes(s)).length, off: off(p) }))
      .sort((a, b) => a.n - b.n || b.off - a.off);
    if (!ready.length) {
      const why = all.filter((p) => cands.some((c) => c.id === p.id)).map((p) => `${p.id} ${p.price || "?"}${p.wasPrice ? ` (was ${p.wasPrice})` : ""}`);
      return console.log(`Nothing ${min}%+ off right now, so no price post: ${why.join(", ")}`);
    }
    const { p } = ready[0];
    const set = flashSets(p).find((s) => !s.posted);
    const { forcePrices, renderSets, priceLine } = await import("./lib/render.mjs");
    forcePrices(true);
    console.log(`\n== ${p.id} / ${set.id}: ${priceLine(p)} (${off(p)}% off)`);
    await renderSets(p, [set], join(HOME, "out", `${today()}-${p.id}`));
    const { postSet } = await import("./lib/post.mjs");
    const ok = await postSet(p, set, { go: Boolean(opts.go) });
    if (!ok) return;
    const now = Date.now();
    set.rendered = new Date(now).toISOString();
    set.posted = new Date(now).toISOString();
    set.hideAt = new Date(now + (f.hideAfterHours ?? 48) * 3600e3).toISOString();
    saveProducts(all);
    const when = new Date(set.hideAt).toLocaleString("en-GB", { timeZone: "Europe/London", weekday: "short", hour: "2-digit", minute: "2-digit" });
    notify(`Price post live: ${p.brand} ${p.name}, ${priceLine(p)}. Goes to Only me ${when}.`);
  },

  /** Price posts past their hideAt go to "Only me" (TikTok Studio, Posts, the post's Privacy menu). With --test "<caption>"
      it opens that post's Privacy menu, saves a screenshot and closes it again, changing nothing. */
  async hide() {
    const { hidePost } = await import("./lib/post.mjs");
    if (opts.test) return hidePost(String(opts.test), { go: false });
    const { captionOf } = await import("./lib/render.mjs");
    const all = products();
    const due = all.flatMap((p) => (p.sets ?? []).filter((s) => s.hideAt && !s.hidden && Date.parse(s.hideAt) <= Date.now()).map((s) => ({ p, s })));
    if (!due.length) return console.log("No price posts due to hide.");
    const failed = [];
    for (const { p, s } of due) {
      try {
        await hidePost(captionOf(s));
        s.hidden = new Date().toISOString();
        saveProducts(all);
        console.log(`Only me now: ${p.id} / ${s.id}`);
      } catch (e) {
        failed.push(`${p.brand} ${p.name} ("${s.caption}"): ${e.message}`);
      }
    }
    if (failed.length) {
      const msg = `Set these price posts to Only me by hand (TikTok Studio, Posts, Privacy): ${failed.join(" | ")}`;
      notify(msg);
      await sendEmail("TikTok Shop: price posts to hide", msg).catch(() => {});
    }
  },

  async clip() {
    const wivy = await import("./lib/wivy.mjs");
    if (opts.models) return console.log(JSON.stringify(await wivy.models(), null, 2));
    if (opts.schema) return console.log(JSON.stringify(await wivy.runtime(opts.schema, opts.mode ?? "image-to-video"), null, 2));
    const all = products();
    const p = all.find((x) => x.id === args[0]);
    if (!p) throw new Error(`No product "${args[0]}". Try: list${ACCOUNT_FLAG}`);
    const model = opts.model ?? config().clipModel ?? "seedance-2.5";
    const mode = opts.mode ?? "image-to-video";
    const count = Number(opts.count ?? 1);
    const seconds = Number(opts.seconds ?? 5);
    // The model's own fields decide what we send (aspect ratio, resolution, duration and image field names vary).
    const schema = await wivy.runtime(model, mode).catch(() => null);
    const props = JSON.stringify(schema ?? {});
    const has = (f) => props.includes(`"${f}"`);
    const dir = join(ROOT, "assets", p.id);
    mkdirSync(dir, { recursive: true });
    p.clips ??= [];
    for (let n = 0; n < count; n++) {
      const photoNo = Number(opts.photo ?? (p.clips.length % (p.photos?.length || 1)) + 1);
      const photo = join(ROOT, p.photos?.[photoNo - 1] ?? "");
      if (!p.photos?.[photoNo - 1]) throw new Error(`${p.id} has no photo ${photoNo}.`);
      const prompt =
        opts.prompt ??
        `The ${p.brand} ${p.name} from the photo, unchanged, as a Christmas gift on a cosy table at home: warm fairy lights, soft bokeh, ` +
          `a gentle slow camera push-in, hands lifting it up to show it off. Photorealistic, natural light, no text, no logos added.`;
      console.log(`\n== ${p.id}: clip ${p.clips.length + 1} from photo ${photoNo} (${model}, ${seconds}s)`);
      const imageId = await wivy.uploadImage(photo);
      const input = { prompt };
      input[has("first_image_id") || !has("image_id") ? "first_image_id" : "image_id"] = imageId;
      if (has("duration_seconds")) input.duration_seconds = seconds;
      else if (has("duration")) input.duration = seconds;
      if (has("resolution")) input.resolution = opts.resolution ?? "720p";
      // Only send an aspect ratio the model takes (Seedance 2.5 only has "adaptive", which follows the photo).
      const ratios = JSON.stringify(schema ?? {}).match(/"aspect_ratio":\{[^}]*?"enum":\[([^\]]*)\]/)?.[1] ?? "";
      if (ratios.includes('"9:16"')) input.aspect_ratio = "9:16";
      const file = `clip-${p.clips.length + 1}.mp4`;
      const { cost } = await wivy.generate({ model, mode, input, out: join(dir, file) });
      p.clips.push(`assets/${p.id}/${file}`);
      saveProducts(all, { edit: true });
      console.log(`  saved assets/${p.id}/${file} (cost: ${cost})`);
    }
  },

  async prune() {
    // Test lots of products and drop the duds fast (Evan: 120 products a day across two accounts; Taro: 20 different
    // products for 20 posts). A product is dropped once it has had `--posts` (8) posts over at least 2 days (slides take
    // 12-48 hours to get pushed) and none got over the winner bar (3x our median). Without --go it only lists them.
    const { readdirSync } = await import("node:fs");
    const prefix = ACCOUNT ? `${ACCOUNT}-` : "";
    let files = [];
    try {
      files = readdirSync(join(HOME, "data", "results")).filter((f) => (ACCOUNT ? f.startsWith(prefix) : /^\d{4}-/.test(f))).sort();
    } catch {}
    if (!files.length) throw new Error("No saved results yet: run `results` or `report` first.");
    const { posts } = readData(`results/${files.at(-1)}`);
    const need = Number(opts.posts ?? 8);
    const bar = winnerBar(posts);
    const all = products();
    const drop = [];
    // Products that make sales (`earner`) are never dropped for low views: views aren't sales (29 Dec 2026: the two
    // products earning ~£7 a day were dropped and posting stopped).
    for (const p of all.filter((x) => x.status !== "dropped" && x.status !== "winner" && !x.earner)) {
      const mine = postsFor(p, posts);
      if (mine.length < need) continue;
      const first = Math.min(...mine.map((x) => Date.parse(x.postedAt)));
      if (Date.now() - first < 2 * 864e5) continue;
      const best = Math.max(...mine.map((x) => x.views));
      if (best >= bar) continue;
      drop.push({ p, posts: mine.length, best });
    }
    console.log(`From data/results/${files.at(-1)}. Winner bar ${k(bar)} views; ${need}+ posts over 2+ days with nothing over it -> drop.`);
    for (const d of drop) console.log(`  drop ${pad(d.p.id, 34)}${d.posts} posts, best ${k(d.best)}`);
    if (!drop.length) return console.log("Nothing to drop.");
    // Never drop the last products we can post: keep at least 3 postable (in the showcase, in stock) after the drop.
    const postable = (x) => x.status !== "dropped" && x.inShowcase === true && !x.soldOut;
    const left = all.filter(postable).length;
    while (drop.length && left - drop.filter((d) => postable(d.p)).length < 3) {
      const keep = drop.findLast((d) => postable(d.p)) ?? drop.at(-1);
      drop.splice(drop.indexOf(keep), 1);
      console.log(`  keeping ${keep.p.id}: dropping it would leave fewer than 3 products to post`);
    }
    if (!drop.length) return console.log("Nothing to drop.");
    if (!opts.go) return console.log(`\n${drop.length} to drop. Run again with --go to mark them dropped in products.json.`);
    for (const d of drop) {
      d.p.status = "dropped";
      d.p.notes = [d.p.notes, `dropped ${today()}: ${d.posts} posts, best ${k(d.best)}`].filter(Boolean).join("; ");
    }
    saveProducts(all, { edit: true });
    console.log(`Marked ${drop.length} dropped.`);
  },

  async scene() {
    // The product in a real setting, the way the winning slideshows show it (in a hand in a car, on a bed with fairy
    // lights, half out of gift wrap): Wivy's image model gets the real product photo and a setting, and is told to keep
    // the product exactly as it is. Saved as assets/<product>/scene-N.jpg and listed on the product (`scenes`); slides
    // use them as "scene" / "scene:N". Check each one by eye: AI still mangles small print (the medicube "PDRN" box).
    // `scene --mood <name> --prompt "…"` makes a hook picture for moods/ instead (no product in it).
    const wivy = await import("./lib/wivy.mjs");
    const model = opts.model ?? config().sceneModel ?? "nano-banana";
    const schemaOf = async (mode) => JSON.stringify((await wivy.runtime(model, mode).catch(() => null)) ?? {});
    const ratio = (props) => (props.includes('"9:16"') ? { aspect_ratio: "9:16" } : {});
    if (opts.mood) {
      const mode = opts.mode ?? "text-to-image";
      const props = await schemaOf(mode);
      if (!opts.prompt) throw new Error('Give the picture: scene --mood motorway-night --prompt "…"');
      const dir = join(ROOT, "moods");
      mkdirSync(dir, { recursive: true });
      const file = `${String(opts.mood).replace(/[^a-z0-9-]+/gi, "-").toLowerCase()}.jpg`;
      const prompt = `${opts.prompt}. Vertical phone photo, photorealistic, natural light, candid, no text, no logos, no famous people.`;
      const { cost } = await wivy.generate({ model, mode, input: { prompt, ...ratio(props) }, out: join(dir, file) });
      const { readFileSync } = await import("node:fs");
      const listFile = join(dir, "moods.json");
      let labels = [];
      try {
        labels = JSON.parse(readFileSync(listFile, "utf8"));
      } catch {}
      labels = labels.filter((m) => m.file !== file).concat({ file, label: String(opts.label ?? opts.prompt).slice(0, 140) });
      writeFileSync(listFile, JSON.stringify(labels, null, 2) + "\n");
      return console.log(`Saved moods/${file} (cost: ${cost}). Look at it before using it.`);
    }
    const all = products();
    const p = all.find((x) => x.id === args[0]);
    if (!p) throw new Error(`No product "${args[0]}". Try: list${ACCOUNT_FLAG}`);
    if (!p.photos?.length) throw new Error(`${p.id} has no photos to start from.`);
    const mode = opts.mode ?? "edit"; // Wivy's name for photo-in, photo-out on nano-banana
    const props = await schemaOf(mode);
    const field = ["image_ids", "image_id", "first_image_id", "reference_image_ids"].find((f) => props.includes(`"${f}"`)) ?? "image_ids";
    const settings = opts.setting
      ? [String(opts.setting)]
      : [
          "held up in one hand inside a parked car at night, the steering wheel soft in the background",
          "held in two hands over a cosy knitted blanket on a bed, warm fairy lights out of focus behind",
          "half unwrapped from Christmas paper on a wooden table, ribbon and a mug of tea beside it",
          "on a kitchen counter in a real UK home, morning light from the window",
          "being handed over as a present by the Christmas tree, a hand reaching to take it",
          "on a bedside table next to a lamp and a book, evening light",
        ];
    const dir = join(ROOT, "assets", p.id);
    mkdirSync(dir, { recursive: true });
    p.scenes ??= [];
    const count = Number(opts.count ?? 3);
    for (let n = 0; n < count; n++) {
      const setting = settings[(p.scenes.length + n) % settings.length];
      const photo = join(ROOT, p.photos[(p.scenes.length + n) % p.photos.length]);
      const prompt =
        `Photograph of the exact product from the reference image, ${setting}. Keep the product, its packaging, colours, ` +
        `logo and every word on it exactly as in the reference: do not redraw, re-letter or add to it. Vertical phone photo, ` +
        `photorealistic, natural colours, shallow depth of field, no added text, no people's faces.`;
      console.log(`\n== ${p.id}: scene ${p.scenes.length + 1} (${model}): ${setting}`);
      const imageId = await wivy.uploadImage(photo);
      const input = { prompt, [field]: field.endsWith("s") ? [imageId] : imageId, ...ratio(props) };
      const file = `scene-${p.scenes.length + 1}.jpg`;
      const { cost } = await wivy.generate({ model, mode, input, out: join(dir, file) });
      p.scenes.push(`assets/${p.id}/${file}`);
      saveProducts(all, { edit: true });
      console.log(`  saved assets/${p.id}/${file} (cost: ${cost})`);
    }
    console.log(`\nLook at every scene against the real product before it's used; delete a bad one and take it out of "scenes".`);
  },

  async posted() {
    const { all, p } = findProduct(args[0]);
    const when = new Date().toISOString();
    for (const s of p.sets ?? []) if (args.slice(1).includes(s.id)) s.posted = when;
    saveProducts(all);
    console.log(`Marked ${args.length - 1} sets posted.`);
  },
};

if (!commands[cmd]) {
  console.log("Commands: " + Object.keys(commands).join(", ") + "  (see tiktok-shop/README.md)");
  process.exit(cmd ? 1 : 0);
}
commands[cmd]().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
