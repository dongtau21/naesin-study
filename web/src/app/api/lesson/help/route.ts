import { HELP_MODES, lessonHelp, type HelpMode } from "@/lib/server/lessonTeacher";
import { apiUser, json } from "@/lib/server/session";

export const maxDuration = 60;

/** 문제 화면의 AI 선생님 (힌트 1·2, 왜 틀렸어, 더 쉽게, 다른 예시로). */
export async function POST(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const b = (await request.json().catch(() => ({}))) as { questionId?: unknown; mode?: unknown; given?: unknown; previous?: unknown };
  if (typeof b.questionId !== "string" || !HELP_MODES.includes(b.mode as HelpMode)) return json({ ok: false, reason: "invalid" }, 400);
  return json(await lessonHelp(me, b.questionId, b.mode as HelpMode, b.given ?? null, typeof b.previous === "string" ? b.previous : ""));
}
