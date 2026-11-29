import { z } from "zod";
import { imageLinks, scanAccounts } from "../../../../hub/_lib/shop/server";
import { shopAction } from "../../../../hub/_lib/shop/request";

/* The latest posts of the slideshow accounts you watch, or of your own account, via Apify. */
export const maxDuration = 300;

export async function POST(request: Request) {
  return shopAction(request, z.object({ which: z.enum(["watched", "mine"]), perAccount: z.number().int().min(10).max(100).default(60) }), async ({ user, body }) => {
    const shop = await scanAccounts(user.id, body.which, body.perAccount);
    return { shop, images: await imageLinks(user.id, shop) };
  });
}
