"use client";

import { useState } from "react";
import { Busy, compact, shortDate } from "../../_lib/ui";
import { Field, Section, input } from "../../projects/fields";
import { groupByProduct, postsFor, verdict, type ProductGroup, type ShopData, type ShopPost } from "../../_lib/shop/types";
import { listOf, type ShopCtx } from "./shop";
import { newProduct, productFromFound } from "./products";

/* Research: products that are selling (the finder), what the slideshow
   accounts you watch are posting and which products break out for them, and
   how your own slideshows are doing by product. */

const usd = (n: number) => `$${compact(Math.round(n))}`;

function useRun(ctx: ShopCtx) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [seconds, setSeconds] = useState(0);
  async function run(path: string, body: unknown) {
    setBusy(true);
    setError("");
    setSeconds(0);
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    try {
      await ctx.act(path, body);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      clearInterval(t);
      setBusy(false);
    }
  }
  return { busy, error, seconds, run };
}

// ---------------------------------------------------------------- the finder

export function FindTab({ ctx }: { ctx: ShopCtx }) {
  const { shop, edit, update, flags, go } = ctx;
  const st = shop.settings;
  const [words, setWords] = useState(st.keywords.join(", "));
  const [hideSkipped, setHideSkipped] = useState(true);
  const [paidOnly, setPaidOnly] = useState(true);
  const { busy, error, seconds, run } = useRun(ctx);
  const set = (patch: Partial<ShopData["settings"]>) => edit({ ...shop, settings: { ...st, ...patch } });
  const added = new Set(shop.products.map((p) => p.found?.productId || p.url).filter(Boolean));
  const skipped = new Set(shop.skipped);
  const rows = (shop.find?.rows ?? []).filter((r) => (!hideSkipped || !skipped.has(r.productId)) && (!paidOnly || r.commission > 0));
  const cost = Math.max(1, st.keywords.length) * 0.07 + 0.03;

  return (
    <div className="space-y-5">
      <Section title="Find products that are selling">
        <p className="text-sm text-text-muted">
          TikTok Shop UK&apos;s best-sellers, from sales data: sorted by <b>video</b>{" "}sales by default, because that&apos;s what slideshows and videos sell. Search for what fits your
          audience, or leave the words empty for the overall top 25.
        </p>
        <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto]">
          <Field label="Product words, 1-2 each, separated by commas" hint="e.g. fleece, cologne, gaming chair, headphones, gift set">
            <input className={input} value={words} onChange={(e) => setWords(e.target.value)} onBlur={() => set({ keywords: listOf(words).slice(0, 12) })} />
          </Field>
          <Field label="Over">
            <select className={input} value={st.period} onChange={(e) => set({ period: e.target.value as typeof st.period })}>
              <option value="lastDay">Yesterday</option>
              <option value="last7Day">Last 7 days</option>
              <option value="last30Day">Last 30 days</option>
            </select>
          </Field>
          <Field label="Sorted by">
            <select className={input} value={st.sortBy} onChange={(e) => set({ sortBy: e.target.value as typeof st.sortBy })}>
              <option value="videoRevenue">Video sales</option>
              <option value="revenue">All sales</option>
              <option value="revenueGrowth">Fastest growing</option>
              <option value="commissionRate">Commission %</option>
              <option value="unitsSold">Units sold</option>
            </select>
          </Field>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const keywords = listOf(words).slice(0, 12);
            edit({ ...shop, settings: { ...st, keywords } });
            void run("find", {});
          }}
          className="flex flex-wrap items-center gap-3"
        >
          <button disabled={busy || !flags.apify} className="rounded-xl bg-accent px-5 py-2.5 font-semibold text-on-accent hover:bg-accent-hover disabled:opacity-70">
            <Busy busy={busy} label={`Finding… ${seconds}s`}>
              Find products
            </Busy>
          </button>
          <span className="text-xs text-text-dim">About ${cost.toFixed(2)} on Apify (25 products per word).</span>
        </form>
        {!flags.apify && <p className="text-sm text-warn">Add APIFY_TOKEN in Vercel to switch on the finder.</p>}
        {error && <p className="text-sm text-accent">{error}</p>}
      </Section>

      {shop.find && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-text-muted">
            <span>
              {shop.find.rows.length} products, found {shortDate(shop.find.at)}
              {shop.find.cost && ` · ${shop.find.cost}`}
            </span>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={paidOnly} onChange={(e) => setPaidOnly(e.target.checked)} /> With commission only
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={hideSkipped} onChange={(e) => setHideSkipped(e.target.checked)} /> Hide skipped
            </label>
          </div>
          {shop.find.problems.map((p) => (
            <p key={p} className="text-sm text-warn">
              {p}
            </p>
          ))}
          <p className="text-xs text-text-dim">Sales are estimates in US dollars across every seller channel. &quot;Paid to creators&quot; = video sales × commission: the pot affiliates shared.</p>
          <div className="grid gap-3 md:grid-cols-2">
            {rows.map((r) => {
              const isAdded = added.has(r.productId) || added.has(r.url);
              return (
                <div key={`${r.productId}-${r.source}`} className={`space-y-2 rounded-2xl border bg-bg-card p-4 ${isAdded ? "border-good" : "border-border"}`}>
                  <a href={r.url} target="_blank" rel="noreferrer" className="line-clamp-2 font-medium hover:text-accent">
                    {r.title}
                  </a>
                  <div className="grid grid-cols-3 gap-2 text-center text-xs">
                    <Stat label="Video sales" value={usd(r.videoRevenue)} />
                    <Stat label="Sold" value={compact(r.units)} />
                    <Stat label="Price" value={`$${r.price.toFixed(2)}`} />
                    <Stat label="Commission" value={r.commission ? `${r.commission}%` : "none"} tone={r.commission >= 10 ? "good" : r.commission ? undefined : "bad"} />
                    <Stat label="Paid to creators" value={usd((r.videoRevenue * r.commission) / 100)} />
                    <Stat label="Growth" value={`${r.growth >= 0 ? "+" : ""}${Math.round(r.growth)}%`} tone={r.growth > 50 ? "good" : r.growth < 0 ? "bad" : undefined} />
                  </div>
                  <div className="flex items-center gap-2">
                    {isAdded ? (
                      <span className="text-sm font-medium text-good">Added ✓</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          const p = productFromFound(r);
                          update((s) => ({ ...s, products: [p, ...s.products] }));
                          go("products", p.id);
                        }}
                        className="rounded-lg bg-accent px-3 py-1.5 text-sm font-semibold text-on-accent hover:bg-accent-hover"
                      >
                        Add to my products
                      </button>
                    )}
                    {!isAdded && (
                      <button
                        type="button"
                        onClick={() => update((s) => ({ ...s, skipped: skipped.has(r.productId) ? s.skipped.filter((x) => x !== r.productId) : [...s.skipped, r.productId] }))}
                        className="text-sm text-text-dim hover:text-accent"
                      >
                        {skipped.has(r.productId) ? "Un-skip" : "Skip"}
                      </button>
                    )}
                    <span className="ml-auto text-xs text-text-dim">{r.source}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "good" | "bad" }) {
  return (
    <div className="rounded-lg bg-bg-elevated px-1 py-1.5">
      <div className={`font-semibold ${tone === "good" ? "text-good" : tone === "bad" ? "text-accent" : "text-text"}`}>{value}</div>
      <div className="text-text-dim">{label}</div>
    </div>
  );
}

// ---------------------------------------------------------------- watched accounts

const median = (xs: number[]) => {
  const a = [...xs].sort((p, q) => p - q);
  return a.length ? a[Math.floor(a.length / 2)] : 0;
};

function accountSummary(posts: ShopPost[]) {
  const times = posts.map((p) => new Date(p.postedAt).getTime()).filter(Boolean);
  const days = times.length > 1 ? Math.max(1, (Math.max(...times) - Math.min(...times)) / 86_400_000) : 1;
  const shopSlides = posts.filter((p) => p.slideshow && p.shopLink);
  const med = median(posts.map((p) => p.views));
  return {
    perDay: posts.length / days,
    slideshowShare: posts.length ? shopSlides.length / posts.length : 0,
    median: med,
    hits: posts.filter((p) => p.views >= Math.max(5 * med, 5_000)).length,
  };
}

/** The sounds used most in these posts. */
function topSounds(posts: ShopPost[]) {
  const m = new Map<string, { n: number; best: number }>();
  for (const p of posts) {
    if (!p.sound || /^(original sound|som original|son original|originalton|suono originale|sonido original)/i.test(p.sound)) continue;
    const x = m.get(p.sound) ?? { n: 0, best: 0 };
    m.set(p.sound, { n: x.n + 1, best: Math.max(x.best, p.views) });
  }
  return [...m.entries()].sort((a, b) => b[1].best - a[1].best).slice(0, 12);
}

export function WatchTab({ ctx }: { ctx: ShopCtx }) {
  const { shop, flags, update, go } = ctx;
  const { busy, error, seconds, run } = useRun(ctx);
  const [per, setPer] = useState(60);
  const posts = shop.watched?.posts ?? [];
  const groups = groupByProduct(posts.filter((p) => p.shopLink));
  const handles = [...new Set(posts.map((p) => p.handle))];
  const sounds = topSounds(posts);

  return (
    <div className="space-y-5">
      <Section title="Slideshow accounts you watch">
        <p className="text-sm text-text-muted">
          {shop.settings.watch.length ? shop.settings.watch.map((h) => `@${h}`).join(", ") : "None yet"} -{" "}
          <button type="button" className="underline" onClick={() => go("playbook")}>
            change in Settings
          </button>
          . Reads each account&apos;s latest posts and groups their shop slideshows by product, so you can see which products are breaking out for them right now.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void run("scan", { which: "watched", perAccount: per });
          }}
          className="flex flex-wrap items-center gap-3"
        >
          <button disabled={busy || !flags.apify || !shop.settings.watch.length} className="rounded-xl bg-accent px-5 py-2.5 font-semibold text-on-accent hover:bg-accent-hover disabled:opacity-70">
            <Busy busy={busy} label={`Reading… ${seconds}s`}>
              Read their latest posts
            </Busy>
          </button>
          <label className="flex items-center gap-2 text-sm text-text-muted">
            <select className="rounded-lg border border-border bg-bg px-2 py-1" value={per} onChange={(e) => setPer(Number(e.target.value))}>
              {[30, 60, 100].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            posts each · about ${((per * 0.003 + 0.001) * Math.max(1, shop.settings.watch.length)).toFixed(2)} on Apify
          </label>
        </form>
        {error && <p className="text-sm text-accent">{error}</p>}
        {shop.watched?.problems.map((p) => (
          <p key={p} className="text-sm text-warn">
            {p}
          </p>
        ))}
      </Section>

      {posts.length > 0 && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {handles.map((h) => {
              const s = accountSummary(posts.filter((p) => p.handle === h));
              return (
                <div key={h} className="rounded-2xl border border-border bg-bg-card p-4 text-sm">
                  <a href={`https://www.tiktok.com/@${h}`} target="_blank" rel="noreferrer" className="font-semibold hover:text-accent">
                    @{h}
                  </a>
                  <p className="mt-1 text-text-muted">
                    {s.perDay.toFixed(0)} posts a day · {Math.round(s.slideshowShare * 100)}% shop slideshows · usually {compact(s.median)} views · {s.hits} breakouts
                  </p>
                </div>
              );
            })}
          </div>
          <p className="text-xs text-text-dim">Read {shortDate(shop.watched?.at)}. Products by their best post: a product with several breakouts is one to try.</p>
          <div className="space-y-2">
            {groups.slice(0, 40).map((g) => (
              <GroupRow
                key={g.key}
                group={g}
                inList={shop.products.some((p) => p.hashtags.length > 0 && p.hashtags.every((t) => g.tags.includes(t)))}
                onAdd={() => {
                  const p = newProduct({ brand: g.tags[0] ?? "", hashtags: g.tags.slice(0, 3), notes: `Seen breaking out for @${g.best.handle}: ${compact(g.best.views)} views (${g.best.url}).` });
                  update((s) => ({ ...s, products: [p, ...s.products] }));
                  go("products", p.id);
                }}
              />
            ))}
          </div>
          {sounds.length > 0 && (
            <Section title="Named sounds they're using (best post first)">
              <ul className="grid gap-1 text-sm sm:grid-cols-2">
                {sounds.map(([name, x]) => (
                  <li key={name} className="flex justify-between gap-2">
                    <span className="truncate">{name}</span>
                    <span className="shrink-0 text-text-dim">
                      {x.n}× · best {compact(x.best)}
                    </span>
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </>
      )}
    </div>
  );
}

function GroupRow({ group: g, inList, onAdd }: { group: ProductGroup; inList: boolean; onAdd: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-2xl border border-border bg-bg-card">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm">
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{g.tags.map((t) => `#${t}`).join(" ")}</span>
          <span className="block text-xs text-text-muted">
            {g.posts.length} post{g.posts.length === 1 ? "" : "s"} · usually {compact(g.median)} · last {shortDate(g.last)}
          </span>
        </span>
        <span className={`shrink-0 text-right font-semibold ${g.best.views >= 10_000 ? "text-good" : ""}`}>
          {compact(g.best.views)}
          <span className="block text-xs font-normal text-text-dim">{g.hits ? `${g.hits} breakout${g.hits > 1 ? "s" : ""}` : "best"}</span>
        </span>
      </button>
      {open && (
        <div className="space-y-3 border-t border-border p-4">
          {g.best.slides.length > 0 && (
            <div className="flex gap-2 overflow-x-auto">
              {g.best.slides.map((src) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={src} src={src} alt="" referrerPolicy="no-referrer" className="h-48 shrink-0 rounded-lg bg-bg-elevated object-contain" />
              ))}
            </div>
          )}
          <p className="text-sm text-text-muted">
            Best: <a href={g.best.url} target="_blank" rel="noreferrer" className="underline">{compact(g.best.views)} views</a>
            {g.best.caption && ` · "${g.best.caption.slice(0, 120)}"`}
            {g.best.sound && ` · sound: ${g.best.sound}`}
          </p>
          <div className="flex flex-wrap gap-1.5 text-xs">
            {g.posts.slice(0, 15).map((p) => (
              <a key={p.url} href={p.url} target="_blank" rel="noreferrer" className="rounded-full bg-bg-elevated px-2 py-0.5 hover:text-accent">
                {compact(p.views)}
              </a>
            ))}
          </div>
          {inList ? (
            <p className="text-sm font-medium text-good">In your products ✓</p>
          ) : (
            <button type="button" onClick={onAdd} className="rounded-lg bg-accent px-3 py-1.5 text-sm font-semibold text-on-accent hover:bg-accent-hover">
              Add to my products
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- your results

export function ResultsTab({ ctx }: { ctx: ShopCtx }) {
  const { shop, flags, update, go } = ctx;
  const { busy, error, seconds, run } = useRun(ctx);
  const posts = shop.mine?.posts ?? [];
  const today = new Date().toDateString();
  const postedToday = posts.filter((p) => new Date(p.postedAt).toDateString() === today).length;
  const matched = new Set<string>();
  const rows = shop.products
    .map((p) => {
      const list = postsFor(p, posts);
      list.forEach((x) => matched.add(x.url));
      return { p, list, best: list.length ? Math.max(...list.map((x) => x.views)) : 0, total: list.reduce((t, x) => t + x.views, 0), v: verdict(list) };
    })
    .sort((a, b) => b.best - a.best);
  const other = groupByProduct(posts.filter((p) => !matched.has(p.url) && p.shopLink));
  const setStatus = (id: string, status: "winner" | "dropped" | "testing") => update((s) => ({ ...s, products: s.products.map((p) => (p.id === id ? { ...p, status } : p)) }));

  return (
    <div className="space-y-5">
      <Section title="Your slideshows, by product">
        {!shop.settings.handle ? (
          <p className="text-sm text-text-muted">
            Add your TikTok Shop account in{" "}
            <button type="button" className="underline" onClick={() => go("playbook")}>
              Settings
            </button>{" "}
            first.
          </p>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void run("scan", { which: "mine", perAccount: 100 });
            }}
            className="flex flex-wrap items-center gap-3"
          >
            <button disabled={busy || !flags.apify} className="rounded-xl bg-accent px-5 py-2.5 font-semibold text-on-accent hover:bg-accent-hover disabled:opacity-70">
              <Busy busy={busy} label={`Reading… ${seconds}s`}>
                Pull @{shop.settings.handle}&apos;s latest 100 posts
              </Busy>
            </button>
            <span className="text-xs text-text-dim">About $0.30 on Apify.{shop.mine?.at && ` Last pulled ${shortDate(shop.mine.at)}.`}</span>
          </form>
        )}
        {error && <p className="text-sm text-accent">{error}</p>}
        {shop.mine?.problems.map((p) => (
          <p key={p} className="text-sm text-warn">
            {p}
          </p>
        ))}
        {posts.length > 0 && (
          <p className="text-sm text-text-muted">
            {postedToday} of {shop.settings.perDay} posted today (when last pulled) · {posts.length} post{posts.length === 1 ? "" : "s"} read · {compact(posts.reduce((t, p) => t + p.views, 0))} views in total. Posts are matched to
            products by their hashtags.
          </p>
        )}
      </Section>

      {posts.length > 0 && (
        <div className="space-y-2">
          {rows.map(({ p, list, best, total, v }) => (
            <div key={p.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-bg-card px-4 py-3 text-sm">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{[p.brand, p.name].filter(Boolean).join(" ") || "Product"}</span>
                <span className={`block text-xs ${v.tone === "good" ? "text-good" : v.tone === "bad" ? "text-accent" : "text-text-dim"}`}>{v.label}</span>
              </span>
              <span className="text-right text-xs text-text-muted">
                {list.length} post{list.length === 1 ? "" : "s"} · best <b className="text-text">{compact(best)}</b> · {compact(total)} total
              </span>
              <span className="flex gap-1.5">
                {v.tone === "good" && p.status !== "winner" && (
                  <button type="button" onClick={() => setStatus(p.id, "winner")} className="rounded-lg border border-good px-2 py-1 text-xs text-good">
                    Mark winner
                  </button>
                )}
                {v.tone === "bad" && p.status !== "dropped" && (
                  <button type="button" onClick={() => setStatus(p.id, "dropped")} className="rounded-lg border border-border px-2 py-1 text-xs hover:border-accent hover:text-accent">
                    Drop
                  </button>
                )}
                {p.status !== "dropped" && (
                  <button type="button" onClick={() => go("make", p.id)} className="rounded-lg bg-accent px-2 py-1 text-xs font-semibold text-on-accent">
                    Make more
                  </button>
                )}
              </span>
            </div>
          ))}
          {other.length > 0 && (
            <Section title="Shop posts that don't match a product">
              <p className="text-sm text-text-muted">Their hashtags don&apos;t include all of any product&apos;s hashtags - check the product&apos;s hashtags match what you post with.</p>
              <ul className="space-y-1 text-sm">
                {other.slice(0, 20).map((g) => (
                  <li key={g.key} className="flex justify-between gap-2">
                    <span className="truncate">{g.tags.map((t) => `#${t}`).join(" ")}</span>
                    <span className="shrink-0 text-text-dim">
                      {g.posts.length} post{g.posts.length === 1 ? "" : "s"} · best {compact(g.best.views)}
                    </span>
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </div>
      )}
    </div>
  );
}
