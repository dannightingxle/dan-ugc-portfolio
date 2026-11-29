import "server-only";
import type { z } from "zod";
import { crossSite } from "../same-origin";
import { claudeEnabled, studioApiUser } from "../studio/data";
import { studioErrorMessage } from "../studio/claude";
import type { HubUser } from "../supabase/server";

/* The TikTok Shop slideshow API routes: feature check, same-site check, body
   validation and readable failures. */

export async function shopAction<S extends z.ZodType>(request: Request, schema: S, run: (args: { user: HubUser; body: z.infer<S> }) => Promise<unknown>, { needsClaude = false } = {}) {
  const blocked = crossSite(request);
  if (blocked) return blocked;
  const auth = await studioApiUser("shop");
  if (!auth.ok) return auth.response;
  if (needsClaude && !claudeEnabled) return Response.json({ error: "Add ANTHROPIC_API_KEY in Vercel to switch on Claude." }, { status: 503 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Bad request." }, { status: 400 });
  try {
    return Response.json(await run({ user: auth.user, body: parsed.data }));
  } catch (e) {
    console.error("Creator Desk shop:", e);
    return Response.json({ error: studioErrorMessage(e) }, { status: 500 });
  }
}
