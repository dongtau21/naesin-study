import { finishStone, type SentAttempt } from "@/lib/server/lesson";
import { apiUser, json } from "@/lib/server/session";

/** A finished stone: save its answers, mark it done, move the concepts forward. */
export async function POST(request: Request, ctx: RouteContext<"/api/lesson/[stone]/finish">) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const { stone } = await ctx.params;
  const body = (await request.json().catch(() => ({}))) as { attempts?: unknown };
  if (!Array.isArray(body.attempts)) return json({ ok: false, reason: "invalid" }, 400);
  return json(await finishStone(me, stone, body.attempts as SentAttempt[]));
}
