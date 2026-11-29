"use client";

import { useState } from "react";
import type { ShopCtx } from "./shop";
import { uploadPicture } from "./upload";

/* Reaction pictures for slide 1. Label each one with what it shows ("man
   staring at phone in shock") so Claude can match it to a line. */

export function MemesTab({ ctx }: { ctx: ShopCtx }) {
  const { shop, images, update, addImages } = ctx;
  const [uploading, setUploading] = useState("");
  const [error, setError] = useState("");

  async function add(files: FileList | null) {
    if (!files?.length) return;
    setError("");
    try {
      for (const [i, f] of [...files].entries()) {
        setUploading(`Uploading ${i + 1} of ${files.length}…`);
        const { path, url } = await uploadPicture(f);
        addImages({ [path]: url });
        update((s) => ({ ...s, memes: [...s.memes, { id: crypto.randomUUID().slice(0, 8), path, label: "", addedAt: new Date().toISOString() }] }));
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setUploading("");
    }
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2 rounded-2xl border border-border bg-bg-card p-4 text-sm text-text-muted">
        <p>
          Slide 1 is a reaction picture: shock, regret, celebration, a smug look. The strongest ones are{" "}
          <b className="text-text">your own</b> - ten minutes pulling faces at your phone (on your own and with your wife) gives you a library that&apos;s yours, safe to use and
          recognisable to your followers.
        </p>
        <p>Label each one with what it shows, so Claude can pick the right one for each line. Each set uses the next meme in turn unless you choose one.</p>
        <label className="inline-block cursor-pointer rounded-xl bg-accent px-4 py-2 font-semibold text-on-accent hover:bg-accent-hover">
          + Add pictures
          <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => void add(e.target.files)} />
        </label>
        {uploading && <p>{uploading}</p>}
        {error && <p className="text-accent">{error}</p>}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {shop.memes.map((m) => (
          <div key={m.id} className="space-y-1.5 rounded-xl border border-border bg-bg-card p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={images[m.path]} alt={m.label} className="aspect-square w-full rounded-lg bg-black object-contain" />
            <input
              className="w-full rounded-lg border border-border bg-bg px-2 py-1 text-xs outline-none focus:border-accent"
              value={m.label}
              placeholder="What it shows"
              onChange={(e) => update((s) => ({ ...s, memes: s.memes.map((x) => (x.id === m.id ? { ...x, label: e.target.value } : x)) }))}
            />
            <button
              type="button"
              onClick={() => update((s) => ({ ...s, memes: s.memes.filter((x) => x.id !== m.id), products: s.products.map((p) => ({ ...p, copy: p.copy.map((c) => (c.memeId === m.id ? { ...c, memeId: "" } : c)) })) }))}
              className="text-xs text-text-dim hover:text-accent"
            >
              Remove
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
