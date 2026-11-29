import { z } from "zod";
import { imageUploadUrl } from "../../../../hub/_lib/shop/server";
import { shopAction } from "../../../../hub/_lib/shop/request";

/* A one-off link to upload a picture (a shop screenshot, product shot or meme) straight from the browser. */
export async function POST(request: Request) {
  return shopAction(request, z.object({ type: z.enum(["image/jpeg", "image/png", "image/webp"]) }), ({ user, body }) => imageUploadUrl(user.id, body.type));
}
