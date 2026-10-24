import { parsePlan } from "@/lib/plan";
import { loadPrefs, savePrefs } from "@/lib/prefs";
import { apiUser, json } from "@/lib/server/session";

/** 매일 커리큘럼 설정 저장: { perDay, weights } (분량 막대기 · AI 어시스턴트). */
export async function PUT(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const plan = parsePlan(await request.json().catch(() => null));
  if (!plan) return json({ ok: false, reason: "invalid" }, 400);
  const prefs = await loadPrefs(me.supabase);
  // 분량 시트는 과목별 개수만 보낸다 → AI가 정한 돌 미루기는 그대로
  const defer = plan.defer ?? prefs.plan?.defer;
  return json(await savePrefs(me.supabase, { ...prefs, plan: defer ? { ...plan, defer } : plan }));
}
