"use client";

import { useEffect, useMemo, useState } from "react";
import { Busy } from "../../_lib/ui";
import { input } from "../../projects/fields";
import { templateCopy, type CopySet, type Meme, type Product } from "../../_lib/shop/types";
import type { Images, ShopCtx } from "./shop";
import { drawSet, loadFont, loadImage, toBlob, type SetImages } from "./render";

/* Make slides: pick a product, get sets of words (Claude or templates), see
   each set as its 3 slides, tweak, and save them to your phone (or download
   them all) to post from the TikTok app. */

const caption = (c: CopySet) => [c.caption.trim(), c.hashtags.map((h) => `#${h}`).join(" ")].filter(Boolean).join(" ");
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "product";

/** Which meme and product shot a set uses: its own pick, else the next in turn. */
function picks(product: Product, memes: Meme[], set: CopySet) {
  const i = Math.max(0, product.copy.findIndex((c) => c.id === set.id));
  const meme = memes.find((m) => m.id === set.memeId) ?? (memes.length ? memes[i % memes.length] : null);
  const photo = product.photos.length ? product.photos[i % product.photos.length] : "";
  return { meme, photo };
}

async function slidesFor(product: Product, memes: Meme[], images: Images, set: CopySet) {
  await loadFont();
  const { meme, photo } = picks(product, memes, set);
  const get = async (path: string | undefined) => (path && images[path] ? loadImage(images[path]).catch(() => null) : null);
  const imgs: SetImages = { meme: await get(meme?.path), screenshot: await get(product.screenshot), photo: await get(photo) };
  return drawSet(imgs, set, product.priceSpot, set.id);
}

async function filesFor(product: Product, memes: Meme[], images: Images, set: CopySet, ready?: HTMLCanvasElement[]) {
  const canvases = ready ?? (await slidesFor(product, memes, images, set));
  const name = `${slug(`${product.brand} ${product.name}`)}-${set.id}`;
  return Promise.all(canvases.map(async (c, i) => new File([await toBlob(c)], `${name}-${i + 1}.jpg`, { type: "image/jpeg" })));
}

export function MakeTab({ ctx }: { ctx: ShopCtx }) {
  const { shop, images, update, act, flags, go } = ctx;
  const live = shop.products.filter((p) => p.status !== "dropped");
  const [productId, setProductId] = useState(ctx.focus);
  const [count, setCount] = useState(10);
  const [writing, setWriting] = useState(false);
  const [zipping, setZipping] = useState("");
  const [error, setError] = useState("");
  const [show, setShow] = useState<"fresh" | "all">("fresh");
  const product = live.find((p) => p.id === productId) ?? live[0];

  if (!live.length)
    return (
      <div className="rounded-2xl border border-dashed border-border p-6 text-center text-text-muted">
        <p>Add a product first.</p>
        <div className="mt-3 flex justify-center gap-2">
          <button type="button" onClick={() => go("products")} className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-on-accent">
            My products
          </button>
          <button type="button" onClick={() => go("find")} className="rounded-xl border border-border px-4 py-2 text-sm">
            Find products
          </button>
        </div>
      </div>
    );

  const setCopy = (fn: (copy: CopySet[]) => CopySet[]) => update((s) => ({ ...s, products: s.products.map((p) => (p.id === product.id ? { ...p, copy: fn(p.copy) } : p)) }));
  const markUsed = (ids: string[]) => setCopy((copy) => copy.map((c) => (ids.includes(c.id) ? { ...c, usedAt: new Date().toISOString() } : c)));
  const sets = product.copy.filter((c) => show === "all" || !c.usedAt);
  const fresh = product.copy.filter((c) => !c.usedAt);

  async function write() {
    setWriting(true);
    setError("");
    try {
      if (flags.claude) await act("copy", { productId: product!.id, count });
      else setCopy((copy) => [...templateCopy(product!, count, shop.settings.tone).map((c) => ({ ...c, id: crypto.randomUUID().slice(0, 8), usedAt: null })), ...copy]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setWriting(false);
    }
  }

  function quick() {
    setCopy((copy) => [...templateCopy(product!, count, shop.settings.tone).map((c) => ({ ...c, id: crypto.randomUUID().slice(0, 8), usedAt: null })), ...copy]);
  }

  async function zipAll() {
    setError("");
    try {
      const { zipSync } = await import("fflate");
      const files: Record<string, Uint8Array> = {};
      const notes: string[] = [];
      for (const [i, set] of fresh.entries()) {
        setZipping(`Making set ${i + 1} of ${fresh.length}…`);
        const dir = `set-${String(i + 1).padStart(2, "0")}`;
        for (const [j, f] of (await filesFor(product!, shop.memes, images, set)).entries()) files[`${dir}/${j + 1}.jpg`] = new Uint8Array(await f.arrayBuffer());
        notes.push(`${dir}: ${caption(set)}`);
      }
      files["captions.txt"] = new TextEncoder().encode(notes.join("\n") + "\n");
      const blob = new Blob([zipSync(files, { level: 0 }) as Uint8Array<ArrayBuffer>], { type: "application/zip" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${slug(`${product!.brand} ${product!.name}`)}-${fresh.length}-sets.zip`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
      markUsed(fresh.map((s) => s.id));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setZipping("");
    }
  }

  const missing = [
    !product.screenshot && "a shop screenshot",
    product.screenshot && !product.priceSpot && "where the price is (tap it on the screenshot)",
    !product.photos.length && "a product shot",
    !shop.memes.length && "some reaction memes (Meme library)",
  ].filter(Boolean);

  return (
    <div className="space-y-5">
      <div className="space-y-3 rounded-2xl border border-border bg-bg-card p-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="w-full space-y-1 sm:w-auto sm:min-w-0 sm:flex-1">
            <span className="text-xs font-medium text-text-muted">Product</span>
            <select className={input} value={product.id} onChange={(e) => setProductId(e.target.value)}>
              {live.map((p) => (
                <option key={p.id} value={p.id}>
                  {[p.brand, p.name].filter(Boolean).join(" ") || "New product"} - {p.copy.filter((c) => !c.usedAt).length} ready
                </option>
              ))}
            </select>
          </label>
          <label className="w-24 space-y-1">
            <span className="text-xs font-medium text-text-muted">How many</span>
            <input className={input} type="number" min={1} max={30} value={count} onChange={(e) => setCount(Math.max(1, Math.min(30, Number(e.target.value) || 1)))} />
          </label>
          <button type="button" disabled={writing} onClick={() => void write()} className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-on-accent hover:bg-accent-hover disabled:opacity-70">
            <Busy busy={writing} label="Claude is writing…">
              {flags.claude ? `Write ${count} new sets` : `Make ${count} sets`}
            </Busy>
          </button>
          {flags.claude && (
            <button type="button" onClick={quick} className="rounded-xl border border-border px-4 py-2 text-sm hover:border-accent hover:text-accent">
              Quick from templates
            </button>
          )}
        </div>
        {missing.length > 0 && (
          <p className="text-sm text-warn">
            Still needs {missing.join(", ")}.{" "}
            <button type="button" className="underline" onClick={() => go(!shop.memes.length && product.screenshot && product.photos.length ? "memes" : "products", product.id)}>
              Add it
            </button>
          </p>
        )}
        {error && <p className="text-sm text-accent">{error}</p>}
      </div>

      {product.copy.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1">
            {(
              [
                ["fresh", `Ready to post (${fresh.length})`],
                ["all", `All (${product.copy.length})`],
              ] as const
            ).map(([k, label]) => (
              <button key={k} type="button" onClick={() => setShow(k)} className={`rounded-full px-3 py-1 text-sm ${show === k ? "bg-text text-bg" : "text-text-muted hover:bg-bg-elevated"}`}>
                {label}
              </button>
            ))}
          </div>
          {fresh.length > 0 && (
            <button type="button" disabled={Boolean(zipping)} onClick={() => void zipAll()} className="ml-auto rounded-xl border border-border px-4 py-2 text-sm hover:border-accent hover:text-accent disabled:opacity-70">
              <Busy busy={Boolean(zipping)} label={zipping}>
                Download {fresh.length} sets (zip)
              </Busy>
            </button>
          )}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {sets.map((set) => (
          <SetCard
            key={set.id}
            product={product}
            memes={shop.memes}
            images={images}
            set={set}
            onChange={(patch) => setCopy((copy) => copy.map((c) => (c.id === set.id ? { ...c, ...patch } : c)))}
            onDelete={() => setCopy((copy) => copy.filter((c) => c.id !== set.id))}
            onUsed={() => markUsed([set.id])}
          />
        ))}
      </div>
      {!sets.length && product.copy.length > 0 && <p className="text-center text-sm text-text-muted">Everything&apos;s been saved. Write some more sets, or show all.</p>}
    </div>
  );
}

function SetCard({
  product,
  memes,
  images,
  set,
  onChange,
  onDelete,
  onUsed,
}: {
  product: Product;
  memes: Meme[];
  images: Images;
  set: CopySet;
  onChange: (patch: Partial<CopySet>) => void;
  onDelete: () => void;
  onUsed: () => void;
}) {
  const [previews, setPreviews] = useState<string[]>([]);
  // The full-size pictures, made with the previews: iPhones only open the share sheet straight from a tap.
  const [files, setFiles] = useState<File[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const { meme, photo } = picks(product, memes, set);
  // Redraw when anything that's on the slides changes (after typing stops).
  const key = useMemo(
    () => JSON.stringify([set.meme, set.deal, set.gift, set.cta, meme?.path, photo, product.screenshot, product.priceSpot, Boolean(meme && images[meme.path]), Boolean(images[product.screenshot])]),
    [set.meme, set.deal, set.gift, set.cta, meme, photo, product.screenshot, product.priceSpot, images],
  );
  useEffect(() => {
    let gone = false;
    const t = setTimeout(async () => {
      try {
        const canvases = await slidesFor(product, memes, images, set);
        if (gone) return;
        setFiles(null);
        void filesFor(product, memes, images, set, canvases).then((f) => !gone && setFiles(f));
        setPreviews(
          canvases.map((c) => {
            const small = document.createElement("canvas");
            small.width = 270;
            small.height = 480;
            small.getContext("2d")!.drawImage(c, 0, 0, 270, 480);
            return small.toDataURL("image/jpeg", 0.8);
          }),
        );
      } catch (e) {
        if (!gone) setError((e as Error).message);
      }
    }, 400);
    return () => {
      gone = true;
      clearTimeout(t);
    };
    // The key covers everything drawn.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  async function save() {
    setSaving(true);
    setError("");
    try {
      const made = files ?? (await filesFor(product, memes, images, set));
      if (navigator.canShare?.({ files: made })) {
        // The caption goes on the clipboard, ready to paste in TikTok.
        void navigator.clipboard?.writeText(caption(set)).catch(() => {});
        await navigator.share({ files: made });
      } else {
        for (const f of made) {
          const a = document.createElement("a");
          a.href = URL.createObjectURL(f);
          a.download = f.name;
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
        }
      }
      onUsed();
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const field = "w-full rounded-lg border border-border bg-bg px-2.5 py-1.5 text-sm outline-none focus:border-accent";
  return (
    <div className={`space-y-3 rounded-2xl border bg-bg-card p-3 ${set.usedAt ? "border-border opacity-70" : "border-border"}`}>
      <div className="grid grid-cols-3 gap-1.5">
        {[0, 1, 2].map((i) =>
          previews[i] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={i} src={previews[i]} alt={`Slide ${i + 1}`} className="aspect-[9/16] w-full rounded-lg bg-black object-cover" />
          ) : (
            <div key={i} className="aspect-[9/16] w-full animate-pulse rounded-lg bg-bg-elevated" />
          ),
        )}
      </div>
      <div className="grid gap-1.5">
        <input className={field} value={set.meme} onChange={(e) => onChange({ meme: e.target.value })} aria-label="Slide 1 line" />
        <input className={field} value={set.deal} onChange={(e) => onChange({ deal: e.target.value })} aria-label="Slide 2 line" />
        <div className="grid grid-cols-2 gap-1.5">
          <input className={field} value={set.gift} onChange={(e) => onChange({ gift: e.target.value })} aria-label="Slide 3 top line" />
          <input className={field} value={set.cta} onChange={(e) => onChange({ cta: e.target.value })} aria-label="Slide 3 lower line" />
        </div>
        <div className="grid grid-cols-[1fr_auto] gap-1.5">
          <input
            className={field}
            value={caption(set)}
            onChange={(e) => {
              const tags = [...e.target.value.matchAll(/#([\p{L}\p{N}_]+)/gu)].map((m) => m[1].toLowerCase());
              onChange({ caption: e.target.value.replace(/#[\p{L}\p{N}_]+/gu, "").replace(/\s+/g, " ").trim(), hashtags: tags.slice(0, 5) });
            }}
            aria-label="Caption and hashtags"
          />
          <select className={`${field} w-32`} value={set.memeId} onChange={(e) => onChange({ memeId: e.target.value })} aria-label="Meme">
            <option value="">{memes.length ? "Meme: next in turn" : "No memes yet"}</option>
            {memes.map((m, i) => (
              <option key={m.id} value={m.id}>
                {m.label || `Meme ${i + 1}`}
              </option>
            ))}
          </select>
        </div>
        {set.memeIdea && !set.memeId && <p className="text-xs text-text-dim">Meme idea: {set.memeIdea}</p>}
      </div>
      {error && <p className="text-xs text-accent">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={saving} onClick={() => void save()} className="rounded-lg bg-accent px-3 py-1.5 text-sm font-semibold text-on-accent hover:bg-accent-hover disabled:opacity-70">
          <Busy busy={saving} label="Making…">
            Save to phone
          </Busy>
        </button>
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(caption(set)).catch(() => {});
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
          className="rounded-lg border border-border px-3 py-1.5 text-sm hover:border-accent hover:text-accent"
        >
          {copied ? "Copied" : "Copy caption"}
        </button>
        {set.usedAt ? (
          <button type="button" onClick={() => onChange({ usedAt: null })} className="text-xs text-text-dim hover:text-accent">
            Saved - put back
          </button>
        ) : null}
        <button type="button" onClick={onDelete} className="ml-auto text-xs text-text-dim hover:text-accent">
          Delete
        </button>
      </div>
    </div>
  );
}
