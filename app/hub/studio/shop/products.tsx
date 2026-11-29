"use client";

import { useState } from "react";
import { Busy, compact } from "../../_lib/ui";
import { useConfirm } from "../../_lib/popups";
import { Field, input } from "../../projects/fields";
import { PRODUCT_STATUSES, STATUS_LABEL, cleanTag, postsFor, verdict, type Found, type Product } from "../../_lib/shop/types";
import { listOf, type ShopCtx } from "./shop";
import { uploadPicture } from "./upload";

/* Your products: what each one is, its shop screenshot (tap where the price
   is), its product shots, and how its posts are doing. */

export function newProduct(patch: Partial<Product> = {}): Product {
  return {
    id: crypto.randomUUID().slice(0, 8),
    name: "",
    brand: "",
    url: "",
    price: "",
    wasPrice: "",
    forWho: "him",
    hashtags: [],
    commission: null,
    notes: "",
    status: "testing",
    screenshot: "",
    photos: [],
    priceSpot: null,
    copy: [],
    addedAt: new Date().toISOString(),
    found: null,
    ...patch,
  };
}

/** A product made from a finder row: the title tidied into brand and name. */
export function productFromFound(f: Found): Product {
  // "[medicube Official] PDRN Kit" names its brand in the brackets; "【BLACK FRIDAY】Anker…" doesn't.
  const bracket = /^\s*[[【(]([^\]】)]+)[\]】)]/.exec(f.title)?.[1] ?? "";
  const clean = f.title.replace(/^\s*[[【(][^\]】)]*[\]】)]\s*/, "").replace(/\s+/g, " ").trim();
  const by = /\bby ([A-Z][\w.&'-]+)/.exec(clean)?.[1];
  const first = clean.split(" ").find((w) => !/^(the|new|a|an|official|genuine|uk)$/i.test(w)) ?? "";
  const brand = (/official/i.test(bracket) ? bracket.replace(/official.*$/i, "").trim() : "") || by || first;
  const esc = brand.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const name = clean
    .replace(new RegExp(`^(the\\s+)?${esc}\\s*`, "i"), "")
    .split(/[|,]| - /)[0]
    .trim()
    .slice(0, 80);
  return newProduct({
    name,
    brand,
    url: f.url,
    commission: f.commission || null,
    hashtags: [cleanTag(brand)].filter(Boolean),
    notes: `Finder: ~$${compact(f.videoRevenue)} video sales and ${compact(f.units)} sold (${f.source}), ${f.growth >= 0 ? "+" : ""}${Math.round(f.growth)}% on the period before.`,
    found: f,
  });
}

export function ProductsTab({ ctx }: { ctx: ShopCtx }) {
  const { shop, edit, go } = ctx;
  const [showDropped, setShowDropped] = useState(false);
  const list = shop.products.filter((p) => showDropped || p.status !== "dropped");
  const dropped = shop.products.filter((p) => p.status === "dropped").length;
  const add = () => edit({ ...shop, products: [newProduct(), ...shop.products] });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={add} className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-on-accent hover:bg-accent-hover">
          + Add a product
        </button>
        <button type="button" onClick={() => go("find")} className="rounded-xl border border-border px-4 py-2 text-sm hover:border-accent hover:text-accent">
          Find products that are selling
        </button>
        {dropped > 0 && (
          <label className="ml-auto flex items-center gap-2 text-sm text-text-muted">
            <input type="checkbox" checked={showDropped} onChange={(e) => setShowDropped(e.target.checked)} /> Show {dropped} dropped
          </label>
        )}
      </div>
      {!list.length && <p className="rounded-2xl border border-dashed border-border p-6 text-center text-text-muted">No products yet. Add one, or find some that are selling.</p>}
      {list.map((p) => (
        <ProductCard key={p.id} ctx={ctx} product={p} />
      ))}
    </div>
  );
}

function ProductCard({ ctx, product: p }: { ctx: ShopCtx; product: Product }) {
  const { shop, update, images, addImages, act, flags, go } = ctx;
  const confirm = useConfirm();
  const [open, setOpen] = useState(!p.name || ctx.focus === p.id);
  const [uploading, setUploading] = useState("");
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const [tags, setTags] = useState(p.hashtags.join(", "));
  // Always on the latest copy: an upload can finish after other edits.
  const set = (patch: Partial<Product> | ((x: Product) => Partial<Product>)) =>
    update((s) => ({ ...s, products: s.products.map((x) => (x.id === p.id ? { ...x, ...(typeof patch === "function" ? patch(x) : patch) } : x)) }));
  const mine = shop.mine ? postsFor(p, shop.mine.posts) : [];
  const v = verdict(mine);

  async function upload(files: FileList | null, kind: "screenshot" | "photos") {
    if (!files?.length) return;
    setError("");
    try {
      const done: { path: string; url: string }[] = [];
      for (const [i, f] of [...files].entries()) {
        setUploading(`Uploading ${i + 1} of ${files.length}…`);
        done.push(await uploadPicture(f));
      }
      addImages(Object.fromEntries(done.map((d) => [d.path, d.url])));
      if (kind === "screenshot") set({ screenshot: done[0].path, priceSpot: null });
      else set((x) => ({ photos: [...x.photos, ...done.map((d) => d.path)].slice(0, 12) }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setUploading("");
    }
  }

  async function read() {
    setReading(true);
    setError("");
    try {
      await act("read", { productId: p.id });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setReading(false);
    }
  }

  return (
    <div className={`rounded-2xl border bg-bg-card ${p.status === "winner" ? "border-good" : "border-border"} ${p.status === "dropped" ? "opacity-60" : ""}`}>
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center gap-3 p-4 text-left">
        {p.photos[0] && images[p.photos[0]] ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={images[p.photos[0]]} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" />
        ) : (
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-bg-elevated text-xs text-text-dim">No pic</span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{[p.brand, p.name].filter(Boolean).join(" ") || "New product"}</span>
          <span className="block truncate text-xs text-text-muted">
            {[p.price && `${p.price}${p.wasPrice ? ` (was ${p.wasPrice})` : ""}`, p.commission != null && `${p.commission}% commission`, `${p.copy.length} sets written`, `${p.copy.filter((c) => c.usedAt).length} saved`]
              .filter(Boolean)
              .join(" · ")}
          </span>
          <span className={`mt-0.5 block text-xs font-medium ${v.tone === "good" ? "text-good" : v.tone === "bad" ? "text-accent" : "text-text-dim"}`}>{v.label}</span>
        </span>
        <span className="shrink-0 text-text-dim">{open ? "▴" : "▾"}</span>
      </button>

      {open && (
        <div className="space-y-5 border-t border-border p-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Brand">
              <input className={input} value={p.brand} onChange={(e) => set({ brand: e.target.value })} placeholder="Trespass" />
            </Field>
            <Field label="Product" className="lg:col-span-2">
              <input className={input} value={p.name} onChange={(e) => set({ name: e.target.value })} placeholder="Half zip fleece" />
            </Field>
            <Field label="Price now (with voucher)">
              <input className={input} value={p.price} onChange={(e) => set({ price: e.target.value })} placeholder="£6.79" />
            </Field>
            <Field label="Was">
              <input className={input} value={p.wasPrice} onChange={(e) => set({ wasPrice: e.target.value })} placeholder="£35.00" />
            </Field>
            <Field label="Gift for">
              <input className={input} value={p.forWho} onChange={(e) => set({ forWho: e.target.value })} placeholder="him" />
            </Field>
            <Field label="Hashtags (brand first)" hint="Your posts are matched to the product by these.">
              <input className={input} value={tags} onChange={(e) => setTags(e.target.value)} onBlur={() => set({ hashtags: listOf(tags.replace(/#/g, " ").replace(/\s+/g, ",")).map(cleanTag).filter(Boolean).slice(0, 6) })} placeholder="trespass, fleece" />
            </Field>
            <Field label="Commission %">
              <input className={input} type="number" min={0} max={100} value={p.commission ?? ""} onChange={(e) => set({ commission: e.target.value === "" ? null : Math.max(0, Math.min(100, Number(e.target.value))) })} />
            </Field>
            <Field label="Status">
              <select className={input} value={p.status} onChange={(e) => set({ status: e.target.value as Product["status"] })}>
                {PRODUCT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABEL[s]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Shop link" className="sm:col-span-2 lg:col-span-3">
              <input className={input} value={p.url} onChange={(e) => set({ url: e.target.value })} placeholder="https://shop.tiktok.com/gb/pdp/…" />
            </Field>
            <Field label="Notes" className="sm:col-span-2 lg:col-span-3" hint="Anything true Claude can use: the discount, the 'lowest price' badge, sold count, when the sale ends.">
              <textarea className={`${input} min-h-16`} value={p.notes} onChange={(e) => set({ notes: e.target.value })} />
            </Field>
          </div>

          <div className="grid gap-5 lg:grid-cols-[minmax(0,280px)_1fr]">
            <div className="space-y-2">
              <p className="text-xs font-medium text-text-muted">Shop screenshot (slide 2)</p>
              {p.screenshot && images[p.screenshot] ? (
                <PriceSpotPicker url={images[p.screenshot]} spot={p.priceSpot} onPick={(priceSpot) => set({ priceSpot })} />
              ) : (
                <p className="rounded-xl border border-dashed border-border p-4 text-xs text-text-dim">
                  In the TikTok app, open the product, wait for the voucher price to show, and screenshot it.
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <label className="cursor-pointer rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:border-accent hover:text-accent">
                  {p.screenshot ? "Replace screenshot" : "Add screenshot"}
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => void upload(e.target.files, "screenshot")} />
                </label>
                {p.screenshot && flags.claude && (
                  <button type="button" disabled={reading} onClick={() => void read()} className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:border-accent hover:text-accent disabled:opacity-60">
                    <Busy busy={reading} label="Reading…">
                      Fill in from screenshot
                    </Busy>
                  </button>
                )}
              </div>
              {p.screenshot && <p className="text-xs text-text-dim">{p.priceSpot ? "Tap the price again to move the circle." : "Tap the price to circle it."}</p>}
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-text-muted">Product shots (slide 3) - each set uses the next one</p>
              <div className="flex flex-wrap gap-2">
                {p.photos.map((path) => (
                  <div key={path} className="relative">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={images[path]} alt="" className="h-28 w-20 rounded-lg bg-bg-elevated object-cover" />
                    <button
                      type="button"
                      aria-label="Remove"
                      onClick={() => set({ photos: p.photos.filter((x) => x !== path) })}
                      className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-text text-[10px] text-bg"
                    >
                      ✕
                    </button>
                  </div>
                ))}
                <label className="grid h-28 w-20 cursor-pointer place-items-center rounded-lg border border-dashed border-border text-center text-xs text-text-dim hover:border-accent hover:text-accent">
                  + Add
                  <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => void upload(e.target.files, "photos")} />
                </label>
              </div>
              <p className="text-xs text-text-dim">The brand&apos;s own photos from the listing, or your own shots. Not other creators&apos; pictures.</p>
            </div>
          </div>

          {uploading && <p className="text-sm text-text-muted">{uploading}</p>}
          {error && <p className="text-sm text-accent">{error}</p>}

          {mine.length > 0 && (
            <p className="text-sm text-text-muted">
              Your posts: {mine.length}, best {compact(Math.max(...mine.map((x) => x.views)))} views, {compact(mine.reduce((t, x) => t + x.views, 0))} in total.
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
            <button type="button" onClick={() => go("make", p.id)} className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-on-accent hover:bg-accent-hover">
              Make slides →
            </button>
            {p.url && (
              <a href={p.url} target="_blank" rel="noreferrer" className="rounded-xl border border-border px-4 py-2 text-sm hover:border-accent hover:text-accent">
                Open in TikTok Shop
              </a>
            )}
            <button
              type="button"
              onClick={async () => {
                if (await confirm({ title: `Delete ${[p.brand, p.name].filter(Boolean).join(" ") || "this product"}?`, message: "Its pictures and slide words go too.", confirmLabel: "Delete", danger: true }))
                  update((s) => ({ ...s, products: s.products.filter((x) => x.id !== p.id) }));
              }}
              className="ml-auto text-sm text-text-dim hover:text-accent"
            >
              Delete
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** The screenshot; tap where the price is and the red circle goes there. */
function PriceSpotPicker({ url, spot, onPick }: { url: string; spot: Product["priceSpot"]; onPick: (s: NonNullable<Product["priceSpot"]>) => void }) {
  return (
    <div className="max-h-[28rem] overflow-y-auto rounded-xl border border-border">
      <div className="relative">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt="Shop screenshot - tap the price"
          className="block w-full cursor-crosshair"
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            onPick({ x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height });
          }}
        />
        {spot && (
          <span
            className="pointer-events-none absolute h-8 w-16 -translate-x-1/2 -translate-y-1/2 rounded-[50%] border-[3px] border-red-500"
            style={{ left: `${spot.x * 100}%`, top: `${spot.y * 100}%` }}
          />
        )}
      </div>
    </div>
  );
}
