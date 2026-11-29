import { z } from "zod";
import { imageLinks, readScreenshot } from "../../../../hub/_lib/shop/server";
import { shopAction } from "../../../../hub/_lib/shop/request";

/* Claude reads a product's shop screenshot: name, prices, who it's for, hashtags and where the price is. */
export const maxDuration = 120;

export async function POST(request: Request) {
  return shopAction(
    request,
    z.object({ productId: z.string().max(40) }),
    async ({ user, body }) => {
      const shop = await readScreenshot(user.id, body.productId);
      return { shop, images: await imageLinks(user.id, shop) };
    },
    { needsClaude: true },
  );
}
