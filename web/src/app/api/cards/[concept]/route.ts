import { reviewCard } from "@/lib/server/cards";
import { apiUser, json } from "@/lib/server/session";

/** 알아 / 몰라 on one review card. */
export async function POST(request: Request, ctx: RouteContext<"/api/cards/[concept]">) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const { concept } = await ctx.params;
  const body = (await request.json().catch(() => ({}))) as { known?: unknown };
  if (typeof body.known !== "boolean") return json({ ok: false, reason: "invalid" }, 400);
  return json(await reviewCard(me, concept, body.known));
}
