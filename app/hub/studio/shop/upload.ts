"use client";

import { SUPABASE_KEY, SUPABASE_URL } from "../../_lib/supabase/config";

/* Pictures go straight from the browser to storage: made a sensible size
   first (a phone screenshot stays sharp; a 12 MP photo shrinks), then
   uploaded by a one-off link. The page shows the local copy straight away. */

const MAX_EDGE = 2000;

async function shrink(f: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(f);
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
    if (blob) return blob;
  } catch {}
  if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) throw new Error(`${f.name} isn't a picture this browser can read - save it as a JPEG or PNG (or screenshot it).`);
  return f;
}

/** Upload one picture; returns where it's stored and a link to show it now. */
export async function uploadPicture(f: File): Promise<{ path: string; url: string }> {
  const blob = await shrink(f);
  const type = blob.type || "image/jpeg";
  const r = await fetch("/api/hub/shop/images", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ type }) });
  const link = (await r.json().catch(() => ({}))) as { path?: string; token?: string; bucket?: string; error?: string };
  if (!r.ok || !link.path || !link.token) throw new Error(link.error ?? "Couldn't upload the picture - try again.");
  const body = new FormData();
  body.append("cacheControl", "3600");
  body.append("", blob);
  const put = await fetch(`${SUPABASE_URL}/storage/v1/object/upload/sign/${link.bucket}/${link.path}?token=${encodeURIComponent(link.token)}`, {
    method: "PUT",
    headers: { apikey: SUPABASE_KEY },
    body,
  });
  if (!put.ok) throw new Error(`${f.name} didn't upload (${put.status}) - try again.`);
  return { path: link.path, url: URL.createObjectURL(blob) };
}
