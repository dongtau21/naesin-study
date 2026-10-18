import { apiUser, json } from "@/lib/server/session";

const REASONS = ["wrong_answer", "unclear", "not_in_range", "typo", "other"];

/** "이 문제 이상해요" — one report per person per question. */
export async function POST(request: Request, ctx: RouteContext<"/api/questions/[id]/report">) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const { id } = await ctx.params;
  const body = (await request.json().catch(() => ({}))) as { reason?: unknown; note?: unknown };
  if (typeof body.reason !== "string" || !REASONS.includes(body.reason)) return json({ ok: false, reason: "invalid" }, 400);
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 300) || null : null;
  const { error } = await me.supabase.from("question_reports").insert({ user_id: me.userId, question_id: id, reason: body.reason, note });
  // already reported = fine
  return json({ ok: !error || error.code === "23505" });
}
