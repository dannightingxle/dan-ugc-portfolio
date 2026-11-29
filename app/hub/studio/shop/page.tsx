import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { studioUser } from "../../_lib/studio/data";
import { ShopStudio } from "./shop";

export const metadata: Metadata = { title: "TikTok Shop slideshows" };

/* TikTok Shop slideshows (a staged feature). */
export default async function ShopPage() {
  if (!(await studioUser("shop"))) notFound();
  return <ShopStudio />;
}
