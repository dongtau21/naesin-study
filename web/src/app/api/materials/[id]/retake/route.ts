import { rereadPhoto } from "@/lib/server/reader";
import { apiUser, json } from "@/lib/server/session";

export const maxDuration = 120;

/** After the browser re-uploaded photo `item`, read just that photo again. */
export async function POST(request: Request, ctx: RouteContext<"/api/materials/[id]/retake">) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const { id } = await ctx.params;
  const body = (await request.json().catch(() => ({}))) as { item?: unknown };
  const item = Number(body.item);
  if (!Number.isInteger(item) || item < 1 || item > 20) return json({ ok: false, reason: "item" }, 400);
  return json(await rereadPhoto(me, id, item));
}
