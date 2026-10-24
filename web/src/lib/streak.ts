/**
 * 연속일: a day counts when you studied 15 minutes (the hidden timer) or finished every stone of the day (완주).
 * Today not counted yet doesn't break the streak — it only breaks once a whole day passes without it.
 */
export const STREAK_MINUTES = 15;

/** rest = 휴식권을 쓴 날 (연속일로 쳐 줌) */
export type StudyDay = { date: string; minutes: number; done: number; total: number; rest?: boolean };
export type DayMark = "complete" | "kept" | "rest" | "some" | "none";

/** Answers (hidden timer) + daily plans (stones done) → one entry per study day. */
export function buildDays(answers: { study_date: string; ms: number }[], plans: { study_date: string; stones: unknown }[], restDays: string[] = []): Map<string, StudyDay> {
  const ms = new Map<string, number>();
  for (const a of answers) ms.set(a.study_date, (ms.get(a.study_date) ?? 0) + a.ms);
  const days = new Map<string, StudyDay>();
  for (const [date, total] of ms) days.set(date, { date, minutes: Math.floor(total / 60_000), done: 0, total: 0 });
  for (const p of plans) {
    const stones = Array.isArray(p.stones) ? (p.stones as { status?: string }[]) : [];
    const d = days.get(p.study_date) ?? { date: p.study_date, minutes: 0, done: 0, total: 0 };
    days.set(p.study_date, { ...d, done: stones.filter((s) => s.status === "done").length, total: stones.length });
  }
  for (const r of restDays) days.set(r, { ...(days.get(r) ?? { date: r, minutes: 0, done: 0, total: 0 }), rest: true });
  return days;
}

export function dayMark(d: StudyDay | undefined): DayMark {
  if (!d) return "none";
  if (d.total > 0 && d.done >= d.total) return "complete";
  if (d.minutes >= STREAK_MINUTES) return "kept";
  if (d.rest) return "rest";
  return d.minutes > 0 || d.done > 0 ? "some" : "none";
}

export const counts = (m: DayMark) => m === "complete" || m === "kept" || m === "rest";

export function shiftDay(day: string, n: number): string {
  const t = new Date(`${day}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}

export type Streak = { count: number; today: boolean };

/** Days in a row ending today (if today counts) or yesterday (if today isn't done yet). */
export function streakOf(days: Map<string, StudyDay>, today: string): Streak {
  const todayCounts = counts(dayMark(days.get(today)));
  let count = 0;
  for (let d = todayCounts ? today : shiftDay(today, -1); counts(dayMark(days.get(d))); d = shiftDay(d, -1)) count++;
  return { count, today: todayCounts };
}

/** Longest run in the history. */
export function bestStreak(days: Map<string, StudyDay>): number {
  const kept = [...days.values()].filter((d) => counts(dayMark(d))).map((d) => d.date).sort();
  let best = 0;
  let run = 0;
  let prev = "";
  for (const d of kept) {
    run = prev && shiftDay(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

export type WeekDay = { date: string; label: string; mark: DayMark; today: boolean; future: boolean };

/** This week, Monday to Sunday, for the dots under the flame. */
export function weekOf(days: Map<string, StudyDay>, today: string): WeekDay[] {
  const weekday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7; // Monday = 0
  const monday = shiftDay(today, -weekday);
  return "월화수목금토일".split("").map((label, i) => {
    const date = shiftDay(monday, i);
    return { date, label, mark: dayMark(days.get(date)), today: date === today, future: date > today };
  });
}

/** What one more stone did to today: did it just keep the streak, or just finish the day? */
export function streakChange(before: StudyDay, after: StudyDay) {
  const b = dayMark(before);
  const a = dayMark(after);
  return { justKept: !counts(b) && counts(a), justCompleted: b !== "complete" && a === "complete" };
}
