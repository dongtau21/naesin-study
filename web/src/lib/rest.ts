// 휴식권 (시안 10-24 휴식권 A+B): 한 달 2장 무료 + 상점에서 산 장. 쓰면 그날은 연속일로 쳐 주고(🔥 유지),
// 남은 돌은 그대로 내일 목록으로 넘어간다(오늘 할 일은 매일 남은 돌에서 새로 고르니까). 시험 D-7부터는 못 쓴다.

export const FREE_PER_MONTH = 2;
/** 시험 며칠 전부터 못 쓰나 */
export const REST_LOCK_DAYS = 7;

export type RestPrefs = {
  /** 휴식권을 쓴 공부 날짜들 (YYYY-MM-DD) */
  days: string[];
  /** 상점에서 사서 아직 안 쓴 장 수 */
  extra: number;
};

export const EMPTY_REST: RestPrefs = { days: [], extra: 0 };
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function parseRest(raw: unknown): RestPrefs | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const days = Array.isArray(r.days) ? [...new Set(r.days.filter((d): d is string => typeof d === "string" && DAY.test(d)))].sort().slice(-60) : [];
  const extra = typeof r.extra === "number" && Number.isFinite(r.extra) ? Math.max(0, Math.min(20, Math.floor(r.extra))) : 0;
  return { days, extra };
}

const monthOf = (day: string) => day.slice(0, 7);

/** 이번 달 무료로 쓴 장 수 (무료 2장 넘게 쓴 건 산 장에서 나간 것) */
export function freeUsed(rest: RestPrefs, today: string): number {
  return Math.min(FREE_PER_MONTH, rest.days.filter((d) => monthOf(d) === monthOf(today)).length);
}

/** 지금 쓸 수 있는 장 수 = 이번 달 무료 남은 것 + 산 것 */
export function ticketsLeft(rest: RestPrefs, today: string): { free: number; extra: number; total: number } {
  const free = FREE_PER_MONTH - freeUsed(rest, today);
  return { free, extra: rest.extra, total: free + rest.extra };
}

const between = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

export type RestBlock = "used" | "none" | "exam" | null;

/** 오늘 쓸 수 있나 (null = 됨). used = 이미 씀, none = 장이 없음, exam = 시험 D-7 안 */
export function restBlock(rest: RestPrefs, today: string, examDate: string | null): RestBlock {
  if (rest.days.includes(today)) return "used";
  if (examDate) {
    const d = between(today, examDate);
    if (d >= 0 && d <= REST_LOCK_DAYS) return "exam";
  }
  return ticketsLeft(rest, today).total > 0 ? null : "none";
}

/** 휴식권 쓰기 → 새 기록 (무료 먼저, 다 쓰면 산 장에서) */
export function spendRest(rest: RestPrefs, today: string): RestPrefs {
  const free = FREE_PER_MONTH - freeUsed(rest, today);
  return { days: [...rest.days, today].sort(), extra: free > 0 ? rest.extra : Math.max(0, rest.extra - 1) };
}

/** 오늘 쓴 휴식권 취소 (조금이라도 하기로 했을 때) — 산 장에서 나갔으면 돌려준다 */
export function cancelRest(rest: RestPrefs, today: string): RestPrefs {
  if (!rest.days.includes(today)) return rest;
  const monthDays = rest.days.filter((d) => monthOf(d) === monthOf(today)).length;
  const paid = monthDays > FREE_PER_MONTH;
  return { days: rest.days.filter((d) => d !== today), extra: paid ? rest.extra + 1 : rest.extra };
}

export const REST_BLOCK_TEXT: Record<Exclude<RestBlock, null>, string> = {
  used: "오늘은 이미 쉬는 날이에요",
  none: "이번 달 휴식권을 다 썼어요 · 상점에서 더 살 수 있어요",
  exam: `시험 D-${REST_LOCK_DAYS}부터는 휴식권을 못 써요`,
};
