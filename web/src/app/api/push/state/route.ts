import { saveState } from "@/lib/server/push";
import { apiUser, json } from "@/lib/server/session";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const n = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 200 ? v : null);

/** 홈의 오늘 할 일이 알려 주는 오늘 상황 (알림 문구에 씀): { day, done, total, behind, exam } */
export async function POST(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const done = n(b.done);
  const total = n(b.total);
  if (typeof b.day !== "string" || !DAY.test(b.day) || done === null || total === null) return json({ ok: false, reason: "invalid" }, 400);
  const exam = typeof b.exam === "string" && DAY.test(b.exam) ? b.exam : null;
  return json({ ok: await saveState(me, { day: b.day, done, total, behind: b.behind === true, exam, ...(b.rest === true ? { rest: true } : {}) }) });
}
