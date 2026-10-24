import { parseScores } from "@/lib/admission";
import { loadPrefs, savePrefs } from "@/lib/prefs";
import { apiUser, json } from "@/lib/server/session";

/** 성적·내신 계산기·관심 대학 저장 (기기를 바꿔도 그대로) */
export async function GET() {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  return json({ ok: true, scores: (await loadPrefs(me.supabase)).scores ?? null });
}

export async function PUT(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const scores = parseScores(await request.json().catch(() => null));
  if (!scores) return json({ ok: false, reason: "invalid" }, 400);
  const prefs = await loadPrefs(me.supabase);
  return json(await savePrefs(me.supabase, { ...prefs, scores }));
}
