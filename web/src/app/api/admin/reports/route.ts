import { amAdmin } from "@/lib/server/people";
import { clearReport } from "@/lib/server/reports";
import { apiUser, json } from "@/lib/server/session";

/** 관리자: 신고 하나 처리함(지우기). SQL 0029 전이면 reason "sql". */
export async function DELETE(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  if (!(await amAdmin(me))) return json({ ok: false, reason: "forbidden" }, 403);
  const b = (await request.json().catch(() => ({}))) as { table?: unknown; id?: unknown };
  if ((b.table !== "pack_reports" && b.table !== "question_reports") || typeof b.id !== "number") return json({ ok: false, reason: "invalid" }, 400);
  const ok = await clearReport(me, b.table, b.id);
  return json(ok ? { ok: true } : { ok: false, reason: "sql" });
}
