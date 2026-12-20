import { randomUUID } from "node:crypto";
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { basename } from "node:path";

/* Wivy (wivy.ai): one pay-as-you-go API for AI video models (Seedance, Kling, Veo, Grok Imagine…). Used to make short
   AI clips of a product from one of its photos. WIVY_API_KEY goes in tiktok-shop/.env (never in git or chat).
   Flow, from wivy.ai/docs: upload the photo as an asset → quote (free) → request → poll → result (signed URLs). */

const BASE = (process.env.WIVY_API_BASE || "https://wivy.ai").replace(/\/$/, "") + "/api/v1";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function key() {
  const k = process.env.WIVY_API_KEY;
  if (!k) throw new Error("No WIVY_API_KEY: add a line WIVY_API_KEY=… to tiktok-shop/.env on this machine.");
  return k;
}

async function api(method, path, body, headers = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { Authorization: `Bearer ${key()}`, ...(body ? { "Content-Type": "application/json" } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text };
  }
  if (!res.ok) throw new Error(`Wivy ${method} ${path}: HTTP ${res.status} ${text.slice(0, 400)}`);
  return { json, res };
}

/** The models, or one model's input schema for a mode (to see its fields: duration, resolution, aspect ratio…). */
export const models = async () => (await api("GET", "/models")).json;
export const runtime = async (model, mode) => (await api("GET", `/models/${model}/runtime?mode=${encodeURIComponent(mode)}`)).json;

/** Upload a local image; returns its asset id once Wivy says it's ready. */
export async function uploadImage(file) {
  const id = randomUUID();
  const bytes = statSync(file).size;
  const { json } = await api("POST", "/assets/uploads", { id, name: basename(file), kind: "image", byteSize: bytes });
  const { url, fields } = json.data ?? {};
  if (!url) throw new Error(`Wivy upload: no storage URL in ${JSON.stringify(json).slice(0, 300)}`);
  const form = new FormData();
  for (const [k, v] of Object.entries(fields ?? {})) form.append(k, v);
  form.append("file", new Blob([readFileSync(file)], { type: /\.png$/i.test(file) ? "image/png" : "image/jpeg" }), basename(file));
  const up = await fetch(url, { method: "POST", body: form });
  if (!up.ok) throw new Error(`Wivy upload to storage: HTTP ${up.status} ${(await up.text()).slice(0, 300)}`);
  await api("POST", `/assets/${id}/complete`, {});
  for (let i = 0; i < 60; i++) {
    const status = (await api("GET", `/assets/${id}`)).json.data?.status;
    if (status === "ready") return id;
    if (["failed", "expired", "deleted"].includes(status)) throw new Error(`Wivy asset ${id} is ${status}.`);
    await sleep(4000);
  }
  throw new Error(`Wivy asset ${id} wasn't ready after 4 minutes.`);
}

/** Every https URL in a result, video-looking ones first. */
function urlsIn(x, out = []) {
  if (typeof x === "string" && /^https:\/\//.test(x)) out.push(x);
  else if (x && typeof x === "object") for (const v of Object.values(x)) urlsIn(v, out);
  return out.sort((a, b) => Number(/\.mp4|video/i.test(b)) - Number(/\.mp4|video/i.test(a)));
}

/** Quote, run and wait for one generation; downloads the first video (or, for an image model, the image) to `out`. Returns { out, cost }. */
export async function generate({ model, mode, input, out, log = console.log }) {
  const quote = (await api("POST", "/quotes", { model, mode, input })).json.data ?? {};
  if (!quote.id && !quote.quoteId) throw new Error(`Wivy quote: unexpected answer ${JSON.stringify(quote).slice(0, 300)}`);
  log(`  quote: up to ${quote.maximum} (${model}, ${mode})`);
  const req = (await api("POST", "/requests", { quoteId: quote.id ?? quote.quoteId, maximum: quote.maximum }, { "Idempotency-Key": randomUUID() })).json.data ?? {};
  const op = req.id;
  if (!op) throw new Error(`Wivy request: no id in ${JSON.stringify(req).slice(0, 300)}`);
  for (let i = 0; ; i++) {
    const { json, res } = await api("GET", `/requests/${op}`);
    const status = json.data?.jobStatus;
    if (status === "succeeded") break;
    if (["failed", "expired", "canceled", "cancelled"].includes(status)) throw new Error(`Wivy job ${op} ${status}: ${JSON.stringify(json.data).slice(0, 400)}`);
    if (i > 200) throw new Error(`Wivy job ${op} still ${status} after ~15 minutes.`);
    await sleep(Math.max(4000, Number(res.headers.get("retry-after") ?? 0) * 1000));
  }
  const result = (await api("GET", `/requests/${op}/result`)).json;
  const url = urlsIn(result.data ?? result)[0];
  if (!url) throw new Error(`Wivy result for ${op} has no URL: ${JSON.stringify(result).slice(0, 400)}`);
  const vid = await fetch(url);
  if (!vid.ok) throw new Error(`Downloading the clip: HTTP ${vid.status}`);
  writeFileSync(out, Buffer.from(await vid.arrayBuffer()));
  return { out, cost: result.data?.cost ?? result.data?.charged ?? quote.maximum, op };
}
