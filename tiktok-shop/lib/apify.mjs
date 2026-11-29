import { readFileSync } from "node:fs";

/* Apify, for the two things we read: UK TikTok Shop best-sellers and public
   TikTok profiles. Needs APIFY_TOKEN (or a saved run passed with --from). */

const BASE = "https://api.apify.com";

export async function runActor(actor, input, seconds = 240) {
  const token = process.env.APIFY_TOKEN;
  if (!token) throw new Error("No APIFY_TOKEN set. Add one, or pass --from <saved dataset .json>.");
  const res = await fetch(`${BASE}/v2/acts/${actor.replace("/", "~")}/run-sync-get-dataset-items?timeout=${seconds}&clean=true`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(input),
    signal: AbortSignal.timeout((seconds + 30) * 1000),
  });
  if (!res.ok) throw new Error(`Apify said ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

/** Items from an Apify run's dataset, by its id (readable by id - e.g. a run started from a Claude session). */
export async function fromDataset(id) {
  const res = await fetch(`${BASE}/v2/datasets/${id}/items?clean=true&format=json`);
  if (!res.ok) throw new Error(`Couldn't read Apify dataset ${id} (${res.status}).`);
  return res.json();
}

/** Items from a saved dataset (an array, or Apify's { items: [...] } wrapper). */
export function fromFile(path) {
  const d = JSON.parse(readFileSync(path, "utf8"));
  return Array.isArray(d) ? d : (d.items ?? []);
}

/** UK TikTok Shop products ranked by sales: ~$0.07 per 25 products, plus a start fee. */
export const topProducts = ({ keywords, period, sortBy, per = 25 }) =>
  runActor("lergassy/tiktok-shop-top-products-scraper", { country: "GB", period, sortBy, maxResultsPerSource: per, ...(keywords?.length ? { keywords } : {}) }, 180);

/** The latest posts of these accounts: ~$0.003 a post. */
export const profilePosts = (handles, per = 60) =>
  runActor("clockworks/tiktok-scraper", { profiles: handles, resultsPerPage: per, profileSorting: "latest", excludePinnedPosts: true, proxyCountryCode: "GB" }, 240);
