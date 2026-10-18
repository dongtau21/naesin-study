import { gradeEssay } from "@/lib/server/essay";
import { apiUser, json } from "@/lib/server/session";

export const maxDuration = 60;

/** AI grades one essay answer point by point (내신식 부분점수). */
export async function POST(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const body = (await request.json().catch(() => ({}))) as { questionId?: unknown; text?: unknown; recheck?: unknown };
  if (typeof body.questionId !== "string" || typeof body.text !== "string") return json({ ok: false, reason: "invalid" }, 400);
  return json(await gradeEssay(me, body.questionId, body.text, body.recheck === true));
}
