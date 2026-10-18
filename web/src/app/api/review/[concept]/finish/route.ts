import { finishReview, type SentAttempt } from "@/lib/server/lesson";
import { apiUser, json } from "@/lib/server/session";

/** A finished 오답 review: save the answers and move the concept's card. */
export async function POST(request: Request, ctx: RouteContext<"/api/review/[concept]/finish">) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const { concept } = await ctx.params;
  const body = (await request.json().catch(() => ({}))) as { attempts?: unknown };
  if (!Array.isArray(body.attempts)) return json({ ok: false, reason: "invalid" }, 400);
  return json(await finishReview(me, concept, body.attempts as SentAttempt[]));
}
