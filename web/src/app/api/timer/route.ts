import { SUBJECTS } from "@/lib/setup";
import { groupLive, liveStop, livePing, logTimer, todayAnswers, todayMinutes } from "@/lib/server/duels";
import { getPack } from "@/lib/server/packs";
import { apiUser, json } from "@/lib/server/session";

const SUBJECT_IDS = [...SUBJECTS.map((s) => s.id as string), "etc"];

/** 타이머 화면: 지금 공부 중인 친구들 + 오늘 과목별 공부 시간(분) + 오늘 푼 문제·맞힌 문제. */
export async function GET() {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const [live, minutes, a] = await Promise.all([groupLive(me), todayMinutes(me, (id) => getPack(id)?.subject ?? null), todayAnswers(me)]);
  return json({ ok: true, live, minutes, answers: a.answers, correct: a.correct });
}

/** 1분마다: { subject, ms } — 그동안 잰 시간을 기록하고 "지금 공부 중"을 알린다. stop이면 공부 중 표시를 끈다. */
export async function POST(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const b = (await request.json().catch(() => ({}))) as { subject?: unknown; ms?: unknown; stop?: unknown };
  if (typeof b.subject !== "string" || !SUBJECT_IDS.includes(b.subject)) return json({ ok: false, reason: "invalid" }, 400);
  const ms = typeof b.ms === "number" && Number.isFinite(b.ms) ? b.ms : 0;
  if (ms >= 1000 && !(await logTimer(me, b.subject, ms))) return json({ ok: false, reason: "setup" });
  if (b.stop === true) await liveStop(me);
  else await livePing(me, b.subject);
  return json({ ok: true });
}
