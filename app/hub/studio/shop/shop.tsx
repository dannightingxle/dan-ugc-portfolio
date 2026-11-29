"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Spinner } from "../../_lib/ui";
import { call } from "../../projects/[id]/studio/studio";
import { Field, Section, input } from "../../projects/fields";
import { cleanHandle, type ShopData } from "../../_lib/shop/types";
import { ProductsTab } from "./products";
import { MakeTab } from "./maker";
import { FindTab, ResultsTab, WatchTab } from "./research";
import { MemesTab } from "./memes";

/* TikTok Shop slideshows: find products that are selling, make 3-slide sets
   for them in bulk, post from your phone, and see which products to double
   down on. */

type Tab = "make" | "products" | "find" | "watch" | "results" | "memes" | "playbook";
const TABS: [Tab, string][] = [
  ["make", "Make slides"],
  ["products", "My products"],
  ["find", "Find products"],
  ["watch", "Watch accounts"],
  ["results", "My results"],
  ["memes", "Meme library"],
  ["playbook", "Playbook & settings"],
];
const API = "/api/hub/shop";

export type Images = Record<string, string>;
export type ShopCtx = {
  shop: ShopData;
  images: Images;
  flags: { claude: boolean; apify: boolean };
  /** Change something (saved a moment later). */
  edit: (next: ShopData) => void;
  /** Change the latest copy (for changes made after something finishes, like an upload). */
  update: (fn: (s: ShopData) => ShopData) => void;
  /** Add links for pictures uploaded on this page. */
  addImages: (more: Images) => void;
  /** Run a server action (saving any edits first); the page takes the result. */
  act: (path: string, body: unknown) => Promise<void>;
  go: (tab: Tab, productId?: string) => void;
  focus: string;
};

export function ShopStudio() {
  const [shop, setShop] = useState<ShopData | null>(null);
  const [images, setImages] = useState<Images>({});
  const [flags, setFlags] = useState({ claude: true, apify: true });
  const [loadError, setLoadError] = useState("");
  const [tab, setTab] = useState<Tab>("make");
  const [focus, setFocus] = useState("");
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">("saved");

  useEffect(() => {
    call<{ shop: ShopData; images: Images; claude: boolean; apify: boolean }>(API, "GET")
      .then((r) => {
        setShop(r.shop);
        setImages(r.images);
        setFlags({ claude: r.claude, apify: r.apify });
        const asked = new URLSearchParams(window.location.search).get("tab");
        if (asked && TABS.some(([k]) => k === asked)) setTab(asked as Tab);
        else if (!r.shop.products.length) setTab("playbook");
      })
      .catch((e: Error) => setLoadError(e.message));
  }, []);

  const latest = useRef<ShopData | null>(null);
  useEffect(() => {
    latest.current = shop;
  }, [shop]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<ShopData | null>(null);
  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    const next = pending.current;
    if (!next) return;
    pending.current = null;
    setSaveState("saving");
    try {
      const { products, memes, settings, skipped } = next;
      await call(API, "PUT", { products, memes, settings: { ...settings, handle: cleanHandle(settings.handle), watch: settings.watch.map(cleanHandle).filter(Boolean) }, skipped });
      setSaveState(pending.current ? "saving" : "saved");
    } catch {
      setSaveState("error");
    }
  }, []);
  const edit = useCallback(
    (next: ShopData) => {
      latest.current = next;
      setShop(next);
      pending.current = next;
      setSaveState("saving");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, 800);
    },
    [flush],
  );
  useEffect(() => {
    const onHide = () => void flush();
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, [flush]);

  const act = useCallback(
    async (path: string, body: unknown) => {
      await flush();
      const r = await call<{ shop: ShopData; images: Images }>(`${API}/${path}`, "POST", body);
      latest.current = r.shop;
      setShop(r.shop);
      setImages((m) => ({ ...m, ...r.images }));
    },
    [flush],
  );

  if (loadError) return <p className="text-accent">{loadError}</p>;
  if (!shop)
    return (
      <p className="flex items-center gap-2 text-text-muted">
        <Spinner /> Opening…
      </p>
    );

  const ctx: ShopCtx = {
    shop,
    images,
    flags,
    edit,
    update: (fn) => latest.current && edit(fn(latest.current)),
    addImages: (more) => setImages((m) => ({ ...m, ...more })),
    act,
    go: (t, productId) => {
      setTab(t);
      if (productId !== undefined) setFocus(productId);
      window.scrollTo({ top: 0 });
    },
    focus,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/hub/studio" className="text-sm text-text-dim hover:text-text">
          ← Studio
        </Link>
        <span className={`flex items-center gap-1.5 text-xs ${saveState === "error" ? "font-medium text-accent" : "text-text-dim"}`}>
          {saveState === "saving" && <Spinner className="h-3 w-3" />}
          {saveState === "saving" ? "Saving…" : saveState === "error" ? "Couldn't save - check your connection" : "Saved automatically"}
        </span>
      </div>
      <div>
        <p className="text-sm font-medium uppercase tracking-widest text-accent">Studio</p>
        <h1 className="font-serif text-4xl">TikTok Shop slideshows</h1>
        <p className="mt-1 text-text-muted">Products that are selling, 3-slide sets made in bulk, posted from your phone - and which ones to double down on.</p>
      </div>

      {!flags.claude && (
        <p className="rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn">
          Claude isn&apos;t switched on: slide words come from templates until <code>ANTHROPIC_API_KEY</code> is added in Vercel.
        </p>
      )}

      <div className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="tablist">
        {TABS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`shrink-0 rounded-full px-4 py-1.5 text-sm transition ${tab === key ? "bg-accent text-on-accent" : "text-text-muted hover:bg-bg-elevated"}`}
          >
            {label}
            {key === "products" && shop.products.length > 0 && <span className="ml-1.5 opacity-70">{shop.products.filter((p) => p.status !== "dropped").length}</span>}
          </button>
        ))}
      </div>

      {tab === "make" && <MakeTab ctx={ctx} />}
      {tab === "products" && <ProductsTab ctx={ctx} />}
      {tab === "find" && <FindTab ctx={ctx} />}
      {tab === "watch" && <WatchTab ctx={ctx} />}
      {tab === "results" && <ResultsTab ctx={ctx} />}
      {tab === "memes" && <MemesTab ctx={ctx} />}
      {tab === "playbook" && <Playbook ctx={ctx} />}
    </div>
  );
}

/** Splits a typed list ("a, b, c") into its items. */
export const listOf = (v: string) =>
  v
    .split(/[,\n]/)
    .map((x) => x.trim())
    .filter(Boolean);

function Playbook({ ctx }: { ctx: ShopCtx }) {
  const { shop, edit } = ctx;
  const st = shop.settings;
  const set = (patch: Partial<ShopData["settings"]>) => edit({ ...shop, settings: { ...st, ...patch } });
  // Typed lists keep what's being typed (trailing commas and all) until you leave the box.
  const [watch, setWatch] = useState(st.watch.join(", "));

  return (
    <div className="space-y-6">
      <Section title="Settings">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Your TikTok Shop account" hint="The affiliate account you post the slideshows on - for My results.">
            <input className={input} value={st.handle} placeholder="@yourhandle" onChange={(e) => set({ handle: e.target.value })} />
          </Field>
          <Field label="Posts a day to aim for" hint="The account we studied posts ~25 a day in bursts.">
            <input className={input} type="number" min={1} max={100} value={st.perDay} onChange={(e) => set({ perDay: Math.max(1, Math.min(100, Number(e.target.value) || 1)) })} />
          </Field>
          <Field label="Who you sell to" hint="Claude writes the lines for them.">
            <input className={input} value={st.audience} onChange={(e) => set({ audience: e.target.value })} />
          </Field>
          <Field label="Tone of the lines">
            <select className={input} value={st.tone} onChange={(e) => set({ tone: e.target.value as typeof st.tone })}>
              <option value="safe">Safe - punchy, every claim true (recommended)</option>
              <option value="spicy">Spicy - mock outrage at the price, still no fake &quot;sold out&quot;</option>
            </select>
          </Field>
          <Field label="Slideshow accounts to learn from" hint="Handles, separated by commas." className="sm:col-span-2">
            <input className={input} value={watch} onChange={(e) => setWatch(e.target.value)} onBlur={() => set({ watch: listOf(watch).map(cleanHandle).filter(Boolean) })} placeholder="lztzy, samcomebackshop, …" />
          </Field>
        </div>
      </Section>

      <Section title="The playbook">
        <div className="space-y-5 text-sm leading-relaxed text-text-muted">
          <div>
            <h3 className="mb-1 font-semibold text-text">The format (3 photo slides + a trending sound + the product link)</h3>
            <ol className="list-decimal space-y-1 pl-5">
              <li>
                <b className="text-text">Reaction meme</b> with a FOMO line naming the brand: &quot;Me after missing the Azzaro sale last year…&quot;
              </li>
              <li>
                <b className="text-text">Shop screenshot</b> with the voucher price circled in red and an arrow: &quot;Lowest it&apos;s been all year 😭&quot;
              </li>
              <li>
                <b className="text-text">Product shot</b>: &quot;Perfect gift for him 🎁&quot; … &quot;on sale here 👇👇&quot;
              </li>
            </ol>
            <p className="mt-1">Caption: a few words at most. Hashtags: brand, product type, the moment (#trespass #fleece #blackfriday).</p>
          </div>
          <div>
            <h3 className="mb-1 font-semibold text-text">Other formats getting millions (from @samcomebackshop, 6.6k followers)</h3>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                <b className="text-text">Problem → myth → fix → price:</b> &quot;How to genuinely unf**k your teeth&quot; / &quot;Get RID of the whitening strips (they don&apos;t work)&quot; / the
                product in hand with labels / the bundle with old prices crossed out ❌ and new ones ✅, &quot;Claim discount!&quot; - 2.3M.
              </li>
              <li>
                <b className="text-text">Glow-up listicle:</b> &quot;How to go from a 6 to a 9&quot; / 1. get rid of this… / 2. and this… / 3. AND THIS… / the product - 1.8M.
              </li>
              <li>
                <b className="text-text">Faceless stat story:</b> aesthetic photos with a surprising stat per slide (&quot;most people hit peak confidence at 32&quot;), ending on the product as the
                fix (&quot;5 for 1 deal ⬇️&quot;) - 4.5M on a book bundle.
              </li>
              <li>
                <b className="text-text">Shop screenshot as a sticker:</b> crop just the price bar from the screenshot and drop it on top of a real photo of the product, rather than a slide of its own.
              </li>
              <li>Most of his big posts are marked as ads: brands seem to be paying to push affiliate slideshows that sell. Make posts a brand would want to put money behind.</li>
            </ul>
          </div>
          <div>
            <h3 className="mb-1 font-semibold text-text">Picking products</h3>
            <ul className="list-disc space-y-1 pl-5">
              <li>Big names people recognise, at a price that makes them stop: the brand does the work.</li>
              <li>
                Use <b className="text-text">Find products</b>: high <i>video</i> revenue means slideshows and videos are what&apos;s selling it; check there&apos;s commission (0% = no open plan).
              </li>
              <li>Gifts for men and dads fit your audience: fleeces, cologne, gaming chairs, headphones, tech - these were his breakouts.</li>
              <li>Take the screenshot when the voucher, &quot;lowest price&quot; badge and sold count are showing.</li>
            </ul>
          </div>
          <div>
            <h3 className="mb-1 font-semibold text-text">The numbers game</h3>
            <ul className="list-disc space-y-1 pl-5">
              <li>Most posts get 200-500 views. About 1 in 15 breaks out (10k-250k). Volume is the strategy.</li>
              <li>Post each product 5-15 times, every time with a different meme, line and sound.</li>
              <li>Spread posts out: a few at a time, not 25 in an hour on a new account.</li>
              <li>
                After 12 posts with nothing over 2k, drop the product. Anything over 10k: make 10 more variations straight away (<b className="text-text">My results</b> tells you which).
              </li>
            </ul>
          </div>
          <div>
            <h3 className="mb-1 font-semibold text-text">A day of it (about an hour)</h3>
            <ol className="list-decimal space-y-1 pl-5">
              <li>Morning: Find products (or check Watch accounts) and add 3-5 products.</li>
              <li>On your phone, screenshot each product page in the TikTok app and add it with a product shot.</li>
              <li>Make slides → write 10 sets per product → Save to phone.</li>
              <li>Post through the day from the TikTok app: Photo mode, pick the 3, add a trending sound, add the product link, paste the caption.</li>
              <li>Evening: pull My results and mark winners.</li>
            </ol>
          </div>
          <div className="rounded-xl bg-warn-soft p-3 text-warn">
            <h3 className="mb-1 font-semibold">Keep the account safe</h3>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                Don&apos;t claim a product is sold out, a pricing mistake or ending when it isn&apos;t - TikTok Shop gives violation points for misleading content and the ASA can act on
                it. The Safe tone keeps every line true.
              </li>
              <li>Reaction stills of celebrities and TV are other people&apos;s pictures. Your own reaction faces (you, or you and your wife) are safer and more yours.</li>
              <li>Brand product photos are generally fine for affiliates; lifestyle shots from other creators aren&apos;t.</li>
              <li>This works best through Black Friday to Christmas. Expect it to slow after mid-December.</li>
            </ul>
          </div>
        </div>
      </Section>
    </div>
  );
}
