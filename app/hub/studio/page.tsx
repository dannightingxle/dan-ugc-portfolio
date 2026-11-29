import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { featuresFor } from "../_lib/features";
import { currentUser } from "../_lib/supabase/server";
import { studioUser } from "../_lib/studio/data";
import { StudioHome } from "./studio-home";

export const metadata: Metadata = { title: "Studio" };

/* Studio home: the personal brand plan, TikTok Shop slideshows, and every tech UGC job's and brand deal's workspace. */
export default async function StudioPage() {
  const [jobs, brand, shop] = await Promise.all([studioUser("studio"), studioUser("brand"), studioUser("shop")]);
  if (!jobs && !brand && !shop) notFound();
  const features = await featuresFor(await currentUser());
  return <StudioHome jobs={Boolean(jobs) && features.includes("studio")} brand={Boolean(brand)} shop={Boolean(shop)} />;
}
