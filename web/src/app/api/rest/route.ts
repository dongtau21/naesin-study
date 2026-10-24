import { loadPrefs, savePrefs } from "@/lib/prefs";
import { cancelRest, EMPTY_REST, restBlock, spendRest, ticketsLeft } from "@/lib/rest";
import { getMyExam } from "@/lib/server/exam";
import { getWallet } from "@/lib/server/records";
import { apiUser, json } from "@/lib/server/session";
import { studyDate } from "@/lib/setup";

/** 휴식권 상태 (홈 오늘 할 일 맨 아래 줄 · /rest 화면). ?full=1 이면 연속일·D-day도 (/rest 화면) */
export async function GET(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const full = new URL(request.url).searchParams.get("full") === "1";
  const today = studyDate(new Date());
  if (full) {
    const w = await getWallet(me);
    const rest = w.prefs.rest ?? EMPTY_REST;
    const dday = w.examDate ? Math.round((Date.parse(`${w.examDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000) : null;
    return json({ ok: true, today: rest.days.includes(today), ...ticketsLeft(rest, today), block: restBlock(rest, today, w.examDate), streak: w.streak.count, studied: w.streak.today, dday });
  }
  const [prefs, exam] = await Promise.all([loadPrefs(me.supabase), getMyExam()]);
  const rest = prefs.rest ?? EMPTY_REST;
  return json({ ok: true, today: rest.days.includes(today), ...ticketsLeft(rest, today), block: restBlock(rest, today, exam?.exam_date ?? null) });
}

/** { action: "use" } 오늘 휴식권 쓰기 · { action: "cancel" } 오늘 쓴 것 취소 (조금이라도 하기로) */
export async function POST(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const b = (await request.json().catch(() => ({}))) as { action?: string };
  const [prefs, exam] = await Promise.all([loadPrefs(me.supabase), getMyExam()]);
  const rest = prefs.rest ?? EMPTY_REST;
  const today = studyDate(new Date());
  let next = rest;
  if (b.action === "use") {
    const block = restBlock(rest, today, exam?.exam_date ?? null);
    if (block) return json({ ok: false, reason: block });
    next = spendRest(rest, today);
  } else if (b.action === "cancel") next = cancelRest(rest, today);
  else return json({ ok: false, reason: "invalid" }, 400);
  const saved = await savePrefs(me.supabase, { ...prefs, rest: next });
  if (!saved.ok) return json({ ok: false, reason: "failed" });
  return json({ ok: true, today: next.days.includes(today), ...ticketsLeft(next, today) });
}
