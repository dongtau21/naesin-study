import { pingGemini } from "@/lib/server/gemini";
import { amAdmin } from "@/lib/server/people";
import { pingPool } from "@/lib/server/pool";
import { apiUser, json } from "@/lib/server/session";

export const maxDuration = 60;

/** 관리자 패널 → AI 상태: ask every AI one tiny question now. */
export async function GET() {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  if (!(await amAdmin(me))) return json({ ok: false, reason: "admin" }, 403);
  const [pool, gemini] = await Promise.all([pingPool(), pingGemini()]);
  return json({ ok: true, pool, gemini });
}
