import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/* Everything lives in plain JSON files in tiktok-shop/, so it can be read,
   edited by hand (or by Claude) and kept in git. */

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

/* Several TikTok accounts: `--account <name>` (or SHOP_ACCOUNT=<name>) runs the tool for accounts/<name>/, which has
   its own config.json (laid over the main one), products.json, local-state.json, plans/, out/ and Chrome profile.
   Without it, everything is in tiktok-shop/ itself as before (the main account, @dansdailydeals). Assets, memes,
   fonts, finder data and .env are shared. */
const flagAt = process.argv.indexOf("--account");
export const ACCOUNT = (flagAt > 1 ? process.argv.splice(flagAt, 2)[1] : process.env.SHOP_ACCOUNT) || "";
if (ACCOUNT && !/^[a-z0-9][a-z0-9_-]*$/i.test(ACCOUNT)) throw new Error(`Bad account name: ${ACCOUNT}`);
/** Where this account's own files live. */
export const HOME = ACCOUNT ? join(ROOT, "accounts", ACCOUNT) : ROOT;
if (ACCOUNT && !existsSync(join(HOME, "config.json"))) throw new Error(`No account "${ACCOUNT}": make accounts/${ACCOUNT}/config.json first (see README).`);
/** The flag to pass on to commands that run again for this account. */
export const ACCOUNT_FLAG = ACCOUNT ? ` --account ${ACCOUNT}` : "";

// Settings that stay on this machine only (APIFY_TOKEN=…), from tiktok-shop/.env, which git ignores.
if (existsSync(join(ROOT, ".env")))
  for (const line of readFileSync(join(ROOT, ".env"), "utf8").split("\n")) {
    const m = /^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }

const readIn = (dir, file, fallback) => (existsSync(join(dir, file)) ? JSON.parse(readFileSync(join(dir, file), "utf8")) : fallback);
const writeIn = (dir, file, data) => {
  mkdirSync(dirname(join(dir, file)), { recursive: true });
  writeFileSync(join(dir, file), JSON.stringify(data, null, 2) + "\n");
};
// Shared files (data/, memes/) are in tiktok-shop/; the account's own (products, run state) in HOME.
const read = (file, fallback) => readIn(ROOT, file, fallback);
const write = (file, data) => writeIn(ROOT, file, data);
const readOwn = (file, fallback) => readIn(HOME, file, fallback);
const writeOwn = (file, data) => writeIn(HOME, file, data);

export const DEFAULT_CONFIG = {
  handle: "",
  watch: ["lztzy", "samcomebackshop"],
  keywords: [],
  period: "last7Day",
  sortBy: "videoRevenue",
  audience: "UK men, dads and people buying gifts for them",
  perDay: 20,
};

// An account's config.json is laid over the main one, so it only needs what differs (handle, perDay, audience, sounds…).
export const config = () => ({ ...DEFAULT_CONFIG, ...read("config.json", {}), ...(ACCOUNT ? readOwn("config.json", {}) : {}) });
/* What the tool records as it runs (when a set was rendered or posted, the
   latest price check) goes in local-state.json, which git ignores, so running
   it never changes products.json: that only changes when the products or
   their sets are edited, and travels between machines through git. */
const LOCAL = "local-state.json";
const PRICE_FIELDS = ["price", "wasPrice", "priceCheckedAt"];
// hideAt / hidden: a price post (the flash lane) and when it goes, or went, to "Only me".
const SET_FIELDS = ["rendered", "posted", "hideAt", "hidden"];

export function products() {
  const base = readOwn("products.json", []);
  const state = readOwn(LOCAL, { products: {}, sets: {} });
  for (const p of base) {
    const local = state.products?.[p.id];
    // A local price check wins when it's newer than the one in products.json.
    if (local?.priceCheckedAt && (!p.priceCheckedAt || local.priceCheckedAt > p.priceCheckedAt)) {
      for (const f of PRICE_FIELDS) if (f in local) p[f] = local[f];
      delete p.priceLine;
    }
    // Whether the last showcase check found it (unknown until the first check).
    if (state.showcase?.[p.id]) {
      p.inShowcase = state.showcase[p.id].in;
      p.soldOut = Boolean(state.showcase[p.id].soldOut);
    }
    for (const s of p.sets ?? []) for (const f of SET_FIELDS) if (state.sets?.[s.id]?.[f] !== undefined) s[f] = state.sets[s.id][f];
  }
  return base;
}

/** Save what running the tool changed (prices, rendered, posted) to local-state.json. With `edit`, the products
    themselves changed too (added, new sets): products.json is rewritten as well. */
export function saveProducts(list, { edit = false } = {}) {
  const state = readOwn(LOCAL, { products: {}, sets: {} });
  state.products ??= {};
  state.sets ??= {};
  state.showcase ??= {};
  for (const p of list) {
    if (typeof p.inShowcase === "boolean") state.showcase[p.id] = { in: p.inShowcase, soldOut: Boolean(p.soldOut), at: new Date().toISOString() };
    if (p.priceCheckedAt) state.products[p.id] = Object.fromEntries(PRICE_FIELDS.map((f) => [f, p[f] ?? ""]));
    for (const s of p.sets ?? []) {
      const v = Object.fromEntries(SET_FIELDS.filter((f) => s[f]).map((f) => [f, s[f]]));
      if (Object.keys(v).length) state.sets[s.id] = v;
    }
  }
  writeOwn(LOCAL, state);
  // inShowcase and soldOut come from the showcase check: local state, not product data.
  const clean = (p) => Object.fromEntries(Object.entries(p).filter(([key]) => key !== "inShowcase" && key !== "soldOut"));
  const cleanSet = (s) => Object.fromEntries(Object.entries(s).filter(([key]) => !SET_FIELDS.includes(key)));
  if (edit) writeOwn("products.json", list.map((p) => ({ ...clean(p), sets: (p.sets ?? []).map((s) => ({ ...cleanSet(s), rendered: null, posted: null })) })));
}
export const saveData = (name, data) => write(`data/${name}`, data);
export const readData = (name) => read(`data/${name}`, null);

/** The meme library: memes/memes.json labels, plus any picture dropped in memes/ without one. */
export function memes() {
  const labelled = read("memes/memes.json", []);
  const files = existsSync(join(ROOT, "memes")) ? readdirSync(join(ROOT, "memes")).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)) : [];
  const known = new Set(labelled.map((m) => m.file));
  // doors-*.jpg are the two-doors backgrounds: used by name ("meme:doors-her.jpg"), never picked in the meme rotation.
  return [...labelled.filter((m) => files.includes(m.file)), ...files.filter((f) => !known.has(f) && !/^doors-/i.test(f)).map((file) => ({ file, label: "" }))];
}

/** The mood library: moods/moods.json, scene pictures for a hook slide (a wet motorway at night, a couple on the sofa,
    someone loaded with shopping bags in the snow…), all our own AI pictures, never film stills or other creators' photos. */
export function moods() {
  const labelled = read("moods/moods.json", []);
  const files = existsSync(join(ROOT, "moods")) ? readdirSync(join(ROOT, "moods")).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)) : [];
  const known = new Set(labelled.map((m) => m.file));
  return [...labelled.filter((m) => files.includes(m.file)), ...files.filter((f) => !known.has(f)).map((file) => ({ file, label: "" }))];
}

export const today = () => new Date().toISOString().slice(0, 10);
export const newId = () => Math.random().toString(36).slice(2, 8);
