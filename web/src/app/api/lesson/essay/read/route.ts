import { readHandwriting } from "@/lib/server/essay";
import { apiUser, json } from "@/lib/server/session";

export const maxDuration = 60;

/** 손글씨 사진 → AI가 읽은 글자 (the student checks it before grading). */
export async function POST(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const body = (await request.json().catch(() => ({}))) as { questionId?: unknown; image?: unknown };
  if (typeof body.questionId !== "string" || typeof body.image !== "string") return json({ ok: false, reason: "invalid" }, 400);
  return json(await readHandwriting(me, body.questionId, body.image.replace(/^data:image\/\w+;base64,/, "")));
}
