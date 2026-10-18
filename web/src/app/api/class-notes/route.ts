import { apiUser, json } from "@/lib/server/session";

import { CLASS_QUESTION } from "@/lib/materials";

/** Save the one-line answer after uploading notes (used later when planning today's path). */
export async function POST(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const b = (await request.json().catch(() => ({}))) as { answer?: unknown; materialId?: unknown };
  const answer = typeof b.answer === "string" ? b.answer.trim() : "";
  if (!answer || answer.length > 1000) return json({ ok: false, reason: "answer" }, 400);
  const materialId = typeof b.materialId === "string" ? b.materialId : null;
  const { data, error } = await me.supabase
    .from("class_notes")
    .insert({ owner_id: me.userId, material_id: materialId, question: CLASS_QUESTION, answer })
    .select("id");
  return json({ ok: !error && data?.length === 1 });
}
