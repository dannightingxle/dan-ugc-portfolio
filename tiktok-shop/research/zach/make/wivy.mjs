// Small Wivy helper for the story-ad test. Run from tiktok-shop/: node --env-file=.env research/zach/make/wivy.mjs <cmd> …
//   schema <model> <mode>                       print a model's input schema for a mode
//   upload <image>                              upload an image, print its asset id
//   quote <model> <mode> <input.json>           free quote (price) only
//   run <model> <mode> <input.json> <outbase>   quote → run → save result JSON + every file it returns (outbase-N.ext)
// Every run is logged with its cost to research/zach/make/spend.jsonl.
import { randomUUID } from "node:crypto";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { runtime, uploadImage } from "../../../lib/wivy.mjs";

const BASE = (process.env.WIVY_API_BASE || "https://wivy.ai").replace(/\/$/, "") + "/api/v1";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Reads (GET) are retried on 429/5xx/network errors: giving up on a poll loses a job that has already been paid for,
// and the retry then pays for it again (the likely cause of ~$1.83 of unlogged charges on 11 Dec 2026).
async function api(method, path, body, headers = {}) {
  if (method !== "GET") return apiOnce(method, path, body, headers);
  for (let t = 0; ; t++) {
    try { return await apiOnce(method, path, body, headers); }
    catch (e) { if (t >= 12 || /HTTP 4(?!29)/.test(e.message)) throw e; await sleep(5000 + 3000 * t); }
  }
}
async function apiOnce(method, path, body, headers = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { Authorization: `Bearer ${process.env.WIVY_API_KEY}`, ...(body ? { "Content-Type": "application/json" } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Wivy ${method} ${path}: HTTP ${res.status} ${text.slice(0, 600)}`);
  return { json: text ? JSON.parse(text) : {}, res };
}
const urls = (x, out = []) => {
  if (typeof x === "string" && /^https:\/\//.test(x)) out.push(x);
  else if (x && typeof x === "object") for (const v of Object.values(x)) urls(v, out);
  return out;
};
const SPEND = new URL("./spend.jsonl", import.meta.url);
const [cmd, ...a] = process.argv.slice(2);

if (cmd === "schema") console.log(JSON.stringify(await runtime(a[0], a[1]), null, 2));
else if (cmd === "upload") console.log(await uploadImage(a[0]));
else if (cmd === "quote" || cmd === "run") {
  const [model, mode, inFile, outbase] = a;
  const input = JSON.parse(readFileSync(inFile, "utf8"));
  const quote = (await api("POST", "/quotes", { model, mode, input })).json.data ?? {};
  console.error(`quote ${model}/${mode}: max ${quote.maximum}`);
  if (cmd === "quote") process.exit(0);
  // Spending cap for a batch: BUDGET_SINCE (ISO time) + BUDGET_MAX (USD). Refuses a run that would go over.
  if (process.env.BUDGET_SINCE && process.env.BUDGET_MAX) {
    const spent = readFileSync(SPEND, "utf8").trim().split("\n").map((l) => JSON.parse(l))
      .filter((r) => r.at >= process.env.BUDGET_SINCE).reduce((t, r) => t + Number(r.cost || 0), 0);
    if (spent + Number(quote.maximum) > Number(process.env.BUDGET_MAX)) throw new Error(`BUDGET: spent ${spent.toFixed(3)}, this run ${quote.maximum}, cap ${process.env.BUDGET_MAX}`);
  }
  const req = (await api("POST", "/requests", { quoteId: quote.id ?? quote.quoteId, maximum: quote.maximum }, { "Idempotency-Key": randomUUID() })).json.data ?? {};
  for (let i = 0; ; i++) {
    const { json, res } = await api("GET", `/requests/${req.id}`);
    const s = json.data?.jobStatus;
    if (s === "succeeded") break;
    if (["failed", "expired", "canceled", "cancelled"].includes(s)) throw new Error(`job ${req.id} ${s}: ${JSON.stringify(json.data).slice(0, 600)}`);
    if (i > 300) throw new Error(`job ${req.id} still ${s}`);
    await sleep(Math.max(4000, Number(res.headers.get("retry-after") ?? 0) * 1000));
  }
  const result = (await api("GET", `/requests/${req.id}/result`)).json;
  writeFileSync(`${outbase}.result.json`, JSON.stringify(result, null, 2));
  const files = [...new Set(urls(result.data ?? result))].filter((u) => !/\.json(\?|$)/.test(u) || true);
  let n = 0;
  for (const u of files) {
    const r = await fetch(u);
    if (!r.ok) continue;
    const ct = r.headers.get("content-type") || "";
    const ext = /video/.test(ct) ? "mp4" : /png/.test(ct) ? "png" : /jpe?g/.test(ct) ? "jpg" : /webp/.test(ct) ? "webp" : /mpeg|mp3/.test(ct) ? "mp3" : /wav/.test(ct) ? "wav" : /json/.test(ct) ? "json" : "bin";
    writeFileSync(`${outbase}-${++n}.${ext}`, Buffer.from(await r.arrayBuffer()));
    console.error(`saved ${outbase}-${n}.${ext} (${ct})`);
  }
  const cost = result.data?.cost ?? result.data?.charged ?? quote.maximum;
  appendFileSync(SPEND, JSON.stringify({ at: new Date().toISOString(), model, mode, out: outbase, quoted: quote.maximum, cost }) + "\n");
  console.log(JSON.stringify({ cost, files: n }));
} else console.error("commands: schema | upload | quote | run");
