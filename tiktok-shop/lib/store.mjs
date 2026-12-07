import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/* Everything lives in plain JSON files in tiktok-shop/, so it can be read,
   edited by hand (or by Claude) and kept in git. */

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

// Settings that stay on this machine only (APIFY_TOKEN=…), from tiktok-shop/.env, which git ignores.
if (existsSync(join(ROOT, ".env")))
  for (const line of readFileSync(join(ROOT, ".env"), "utf8").split("\n")) {
    const m = /^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }

const read = (file, fallback) => (existsSync(join(ROOT, file)) ? JSON.parse(readFileSync(join(ROOT, file), "utf8")) : fallback);
const write = (file, data) => {
  mkdirSync(dirname(join(ROOT, file)), { recursive: true });
  writeFileSync(join(ROOT, file), JSON.stringify(data, null, 2) + "\n");
};

export const DEFAULT_CONFIG = {
  handle: "",
  watch: ["lztzy", "samcomebackshop"],
  keywords: [],
  period: "last7Day",
  sortBy: "videoRevenue",
  audience: "UK men, dads and people buying gifts for them",
  perDay: 20,
};

export const config = () => ({ ...DEFAULT_CONFIG, ...read("config.json", {}) });
/* What the tool records as it runs (when a set was rendered or posted, the
   latest price check) goes in local-state.json, which git ignores, so running
   it never changes products.json: that only changes when the products or
   their sets are edited, and travels between machines through git. */
const LOCAL = "local-state.json";
const PRICE_FIELDS = ["price", "wasPrice", "priceCheckedAt"];
// hideAt / hidden: a price post (the flash lane) and when it goes, or went, to "Only me".
const SET_FIELDS = ["rendered", "posted", "hideAt", "hidden"];

export function products() {
  const base = read("products.json", []);
  const state = read(LOCAL, { products: {}, sets: {} });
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
  const state = read(LOCAL, { products: {}, sets: {} });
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
  write(LOCAL, state);
  // inShowcase and soldOut come from the showcase check: local state, not product data.
  const clean = (p) => Object.fromEntries(Object.entries(p).filter(([key]) => key !== "inShowcase" && key !== "soldOut"));
  const cleanSet = (s) => Object.fromEntries(Object.entries(s).filter(([key]) => !SET_FIELDS.includes(key)));
  if (edit) write("products.json", list.map((p) => ({ ...clean(p), sets: (p.sets ?? []).map((s) => ({ ...cleanSet(s), rendered: null, posted: null })) })));
}
export const saveData = (name, data) => write(`data/${name}`, data);
export const readData = (name) => read(`data/${name}`, null);

/** The meme library: memes/memes.json labels, plus any picture dropped in memes/ without one. */
export function memes() {
  const labelled = read("memes/memes.json", []);
  const files = existsSync(join(ROOT, "memes")) ? readdirSync(join(ROOT, "memes")).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)) : [];
  const known = new Set(labelled.map((m) => m.file));
  return [...labelled.filter((m) => files.includes(m.file)), ...files.filter((f) => !known.has(f)).map((file) => ({ file, label: "" }))];
}

export const today = () => new Date().toISOString().slice(0, 10);
export const newId = () => Math.random().toString(36).slice(2, 8);
