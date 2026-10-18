import { getTodayPlan, savePlan, todayStats } from "@/lib/server/today";
import { apiUser, json } from "@/lib/server/session";

/** Today's saved plan (if any) and where question-making stands. */
export async function GET() {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const [plan, stats] = await Promise.all([getTodayPlan(me), todayStats(me)]);
  return json({ ok: true, plan, stats });
}

/** Save today's plan for the chosen condition (0 방전 … 4 쌩쌩). */
export async function POST(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const b = (await request.json().catch(() => ({}))) as { condition?: unknown };
  const condition = Number(b.condition);
  if (!Number.isInteger(condition) || condition < 0 || condition > 4) return json({ ok: false, reason: "condition" }, 400);
  const stones = await savePlan(me, condition);
  return stones ? json({ ok: true, stones }) : json({ ok: false, reason: "failed" });
}
