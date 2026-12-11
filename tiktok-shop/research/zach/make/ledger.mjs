// What Wivy really charged since a time, against our own log (spend.jsonl). Read-only, free.
// node --env-file=.env research/zach/make/ledger.mjs 2026-12-11T22:26:00Z
import { readFileSync } from "node:fs";
const since = process.argv[2], h = { headers: { Authorization: `Bearer ${process.env.WIVY_API_KEY}` } };
let items = [], cursor = null;
for (let i = 0; i < 20; i++) {
  const r = await (await fetch(`https://wivy.ai/api/v1/requests?limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`, h)).json();
  const got = r.data?.items ?? []; items.push(...got);
  cursor = r.data?.nextCursor ?? r.data?.cursor ?? null;
  if (i === 0) console.log("paging keys:", Object.keys(r.data ?? {}).join(","));
  if (!cursor || !got.length || got.at(-1).createdAt < since) break;
}
items = [...new Map(items.map((x) => [x.id, x])).values()].filter((x) => x.createdAt >= since);
const by = {};
for (const x of items) { const k = `${x.model} ${x.jobStatus}`; (by[k] ??= { n: 0, charged: 0 }).n++; by[k].charged += Number(x.charged); }
console.table(by);
const log = readFileSync(new URL("./spend.jsonl", import.meta.url), "utf8").trim().split("\n").map(JSON.parse).filter((r) => r.at >= since);
const lb = {}; for (const r of log) { (lb[r.model] ??= { n: 0, cost: 0 }).n++; lb[r.model].cost += Number(r.cost); }
console.table(lb);
console.log("charged", items.reduce((t, x) => t + Number(x.charged), 0).toFixed(3), "logged", log.reduce((t, r) => t + Number(r.cost), 0).toFixed(3));
