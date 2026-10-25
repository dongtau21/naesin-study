import { parseSgb } from "@/lib/sgb";
import { apiUser, json } from "@/lib/server/session";

/**
 * 친구들이 공개한 생기부 리포트 (같은 학교 · 학년, 주인이 "친구에게 공개" 켠 것만 — SQL 0028 group_sgb).
 * SQL 전이면 { ok: false, reason: "sql" }.
 */
export async function GET() {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const { data, error } = await me.supabase.rpc("group_sgb");
  if (error) return json({ ok: false, reason: "sql" });
  const friends = ((data as { id: string; name: string; report: unknown }[] | null) ?? [])
    .map((f) => ({ id: f.id, name: f.name, report: parseSgb(f.report) }))
    .filter((f) => f.report);
  return json({ ok: true, friends });
}
