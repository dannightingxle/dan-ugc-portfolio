import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/* Everything lives in plain JSON files in tiktok-shop/, so it can be read,
   edited by hand (or by Claude) and kept in git. */

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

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
export const products = () => read("products.json", []);
export const saveProducts = (list) => write("products.json", list);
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
