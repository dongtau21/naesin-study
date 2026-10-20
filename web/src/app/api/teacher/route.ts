import { teacherTurn } from "@/lib/server/teacher";

export const maxDuration = 120;
import { apiUser, json } from "@/lib/server/session";

/** AI 선생님: one chat turn (text, and optionally a material just uploaded from the chat). */
/** 새 대화: forget the chat (쌤 강조 marks stay; they're part of the plan). */
export async function DELETE() {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const { error } = await me.supabase.from("teacher_messages").delete().eq("user_id", me.userId);
  return json({ ok: !error });
}

export async function POST(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const b = (await request.json().catch(() => ({}))) as { text?: unknown; materialId?: unknown };
  const text = typeof b.text === "string" ? b.text : "";
  const materialId = typeof b.materialId === "string" && /^[0-9a-f-]{36}$/.test(b.materialId) ? b.materialId : null;
  const res = await teacherTurn(me, text, materialId);
  return json(res, res.ok ? 200 : res.reason === "empty" ? 400 : 200);
}
