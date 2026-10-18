import { readNextChunk } from "@/lib/server/reader";
import { apiUser, json } from "@/lib/server/session";

// A chunk can take a while (PDF upload to Gemini + reading 10 pages).
export const maxDuration = 120;

/** Read the next chunk of one of my materials; the screen calls this repeatedly while open. */
export async function POST(_request: Request, ctx: RouteContext<"/api/materials/[id]/read">) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const { id } = await ctx.params;
  return json(await readNextChunk(me, id));
}
