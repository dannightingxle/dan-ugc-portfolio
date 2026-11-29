import { z } from "zod";
import { imageLinks, writeCopy } from "../../../../hub/_lib/shop/server";
import { shopAction } from "../../../../hub/_lib/shop/request";

/* Claude writes fresh slide words for one product. */
export const maxDuration = 300;

export async function POST(request: Request) {
  return shopAction(
    request,
    z.object({ productId: z.string().max(40), count: z.number().int().min(1).max(30).default(10) }),
    async ({ user, body }) => {
      const shop = await writeCopy(user.id, body.productId, body.count);
      return { shop, images: await imageLinks(user.id, shop) };
    },
    { needsClaude: true },
  );
}
