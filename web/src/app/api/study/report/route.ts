import { getPack } from "@/lib/server/packs";
import { apiUser, json } from "@/lib/server/session";

const KINDS = ["not_in_range", "missing", "wrong"] as const;

/** "여기 범위 아니에요!" / "나 범위 빠졌어요!" / "내용이 틀렸어요" on a study pack. */
export async function POST(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const b = (await request.json().catch(() => ({}))) as { packId?: unknown; kind?: unknown; note?: unknown };
  if (typeof b.packId !== "string" || !getPack(b.packId) || !KINDS.includes(b.kind as (typeof KINDS)[number])) return json({ ok: false, reason: "invalid" }, 400);
  const note = typeof b.note === "string" ? b.note.trim().slice(0, 500) || null : null;
  const { error } = await me.supabase.from("pack_reports").insert({ pack_id: b.packId, kind: b.kind, note });
  // 42P01: migration 0019 hasn't run yet
  if (error) return json({ ok: false, reason: error.code === "42P01" ? "setup" : "failed" });
  return json({ ok: true });
}
