import { setPersonStatus, type PersonStatus } from "@/lib/server/people";
import { apiUser, json } from "@/lib/server/session";

const STATUSES: PersonStatus[] = ["approved", "paused", "pending"];

/** 친구 승인: approve / pause / back to waiting (admin only; the database refuses anyone else). */
export async function POST(request: Request, ctx: RouteContext<"/api/people/[id]">) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const { id } = await ctx.params;
  const body = (await request.json().catch(() => ({}))) as { status?: unknown };
  if (!STATUSES.includes(body.status as PersonStatus)) return json({ ok: false, reason: "invalid" }, 400);
  const ok = await setPersonStatus(me, id, body.status as PersonStatus);
  return json({ ok }, ok ? 200 : 403);
}
