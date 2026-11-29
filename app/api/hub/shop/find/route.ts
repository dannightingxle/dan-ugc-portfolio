import { z } from "zod";
import { findProducts, imageLinks } from "../../../../hub/_lib/shop/server";
import { shopAction } from "../../../../hub/_lib/shop/request";

/* The product finder: UK TikTok Shop best-sellers for your words, via Apify. */
export const maxDuration = 300;

export async function POST(request: Request) {
  return shopAction(request, z.object({}).passthrough(), async ({ user }) => {
    const shop = await findProducts(user.id);
    return { shop, images: await imageLinks(user.id, shop) };
  });
}
