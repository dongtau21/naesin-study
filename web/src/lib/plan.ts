// 매일 커리큘럼 (docs/superpowers/specs/2026-10-20-daily-plan-design.md): 하루 돌 개수 → 오늘 할 돌, 시험까지 단계 날짜.
// 규칙으로만 계산한다 (AI 한도 0). 홈·분량 막대기·AI 어시스턴트·서버가 같이 쓴다.
import type { PackSubject } from "@/lib/packs";

export type PlanPrefs = { perDay: number; weights: Partial<Record<PackSubject, number>> };
/** 분량 막대기 열기 (홈의 📅 분량·업데이트 공지가 보냄) */
export const OPEN_PLAN = "open-plan";
export const DEFAULT_PLAN: PlanPrefs = { perDay: 6, weights: {} };
export const PER_DAY_MIN = 2;
export const PER_DAY_MAX = 20;
/** 돌 하나 평균 (개념 몇 쪽 읽기 ~ 실전 문제 한 묶음) */
export const MIN_PER_STONE = 12;
export const LEVELS = [
  { from: 2, name: "여유" },
  { from: 5, name: "보통" },
  { from: 9, name: "빡셈" },
  { from: 14, name: "지옥" },
];
/** 기억 지키기: 끝낸 지 이만큼 된 개념 돌을 다시 가린다 (간격 반복) */
export const SPACED_DAYS = [1, 3, 7, 14];

export const levelOf = (n: number) => [...LEVELS].reverse().find((l) => n >= l.from)!.name;
export const minutesText = (n: number) => {
  const m = n * MIN_PER_STONE;
  return m >= 60 ? `약 ${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ""}` : `약 ${m}분`;
};

export function parsePlan(raw: unknown): PlanPrefs | null {
  const r = raw as { perDay?: unknown; weights?: unknown } | null | undefined;
  if (!r || typeof r.perDay !== "number") return null;
  const weights: PlanPrefs["weights"] = {};
  for (const [k, v] of Object.entries((r.weights as Record<string, unknown>) ?? {})) if (typeof v === "number" && v >= 0 && v <= 3) weights[k as PackSubject] = v;
  return { perDay: Math.max(PER_DAY_MIN, Math.min(PER_DAY_MAX, Math.round(r.perDay))), weights };
}

export type PlanStone = { packId: string; title: string; subject: PackSubject; k: number; name: string; key: string };
type PackLike = { id: string; title: string; subject: PackSubject; stages: { name: string; key: string }[] };

/** 과목마다 아직 안 끝낸 돌 (단원 순서·돌 순서 그대로). */
export function queues(packs: PackLike[], isDone: (packId: string, k: number) => boolean): Partial<Record<PackSubject, PlanStone[]>> {
  const out: Partial<Record<PackSubject, PlanStone[]>> = {};
  for (const p of packs)
    p.stages.forEach((s, k) => {
      if (isDone(p.id, k)) return;
      (out[p.subject] ??= []).push({ packId: p.id, title: p.title, subject: p.subject, k, name: s.name, key: s.key });
    });
  return out;
}

/**
 * 오늘 할 돌 n개: 과목마다 (비율 × 남은 돌) 만큼 나눠서, 앞에서부터. 남은 게 없는 과목은 건너뛰고 다른 과목이 채운다.
 * 과목 순서는 섞어서 (영어 → 한국사 → 과학 → 영어 …) 한 과목만 몰아서 하지 않게.
 */
export function pickToday(q: Partial<Record<PackSubject, PlanStone[]>>, plan: PlanPrefs, n = plan.perDay): PlanStone[] {
  const subjects = (Object.keys(q) as PackSubject[]).filter((s) => q[s]!.length && (plan.weights[s] ?? 1) > 0);
  if (!subjects.length) return [];
  const want = subjects.map((s) => (plan.weights[s] ?? 1) * Math.sqrt(q[s]!.length));
  const sum = want.reduce((a, b) => a + b, 0);
  const share = subjects.map((s, i) => Math.min(q[s]!.length, (want[i] / sum) * n));
  const count = share.map(Math.floor);
  // 남는 자리는 소수점이 큰 과목부터, 그래도 남으면 돌이 남은 과목에
  let left = Math.min(n, subjects.reduce((a, s) => a + q[s]!.length, 0)) - count.reduce((a, b) => a + b, 0);
  const order = share.map((v, i) => ({ i, r: v - Math.floor(v) })).sort((a, b) => b.r - a.r);
  for (let pass = 0; left > 0 && pass < 50; pass++)
    for (const { i } of order) {
      if (left <= 0) break;
      if (count[i] < q[subjects[i]]!.length) {
        count[i]++;
        left--;
      }
    }
  const out: PlanStone[] = [];
  for (let round = 0; out.length < n; round++) {
    let added = false;
    subjects.forEach((s, i) => {
      if (round < count[i]) {
        out.push(q[s]![round]);
        added = true;
      }
    });
    if (!added) break;
  }
  return out;
}

const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const between = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
export const shortDate = (day: string) => `${Number(day.slice(5, 7))}/${Number(day.slice(8, 10))}`;

export type Phase = { name: string; what: string; from: string; to: string; squeezed?: boolean };
export type Forecast = { phases: Phase[]; r1End: string; late: boolean; tight: boolean; need: number | null; daysLeft: number | null };

/**
 * 시험까지 계획: 1회독(남은 돌) → 2회독(빈칸 회독·오답·헷갈린 것, 전체의 30%) → 3회독(백지·실전 3·심화, 20%) → 직전 1주.
 * curriculum-v2: 1회독은 시험 2~3주 전까지. 늦으면 late + 맞추려면 하루 몇 돌(need).
 */
export function forecast(remaining: number, total: number, perDay: number, today: string, exam: string | null): Forecast {
  const r1Days = Math.max(1, Math.ceil(remaining / perDay));
  const r1End = remaining ? addDays(today, r1Days - 1) : today;
  if (!exam) return { phases: [{ name: "1회독", what: "모든 돌", from: today, to: r1End }], r1End, late: false, tight: false, need: null, daysLeft: null };
  const daysLeft = between(today, exam);
  const finalFrom = addDays(exam, -6);
  const deadline = addDays(exam, -14);
  const late = remaining > 0 && r1End > deadline;
  const tight = !late && remaining > 0 && r1End > addDays(exam, -21);
  const need = late ? Math.ceil(remaining / Math.max(1, between(today, deadline) + 1)) : null;
  const r2Days = Math.max(2, Math.ceil((total * 0.3) / perDay));
  const r3Days = Math.max(2, Math.ceil((total * 0.2) / perDay));
  const phases: Phase[] = [];
  if (remaining) phases.push({ name: "1회독", what: "모든 돌 (개념·암기·서술형·실전·심화)", from: today, to: r1End });
  let at = remaining ? addDays(r1End, 1) : today;
  const push = (name: string, what: string, days: number) => {
    if (at >= finalFrom) return;
    let to = addDays(at, days - 1);
    const squeezed = to >= finalFrom;
    if (squeezed) to = addDays(finalFrom, -1);
    phases.push({ name, what, from: at, to, squeezed });
    at = addDays(to, 1);
  };
  push("2회독", "빈칸 회독 + 못 고친 오답 + 헷갈린 문장 (빠르게)", r2Days);
  push("3회독", "백지 복원 + 실전 3단계·심화", r3Days);
  if (at < finalFrom) phases.push({ name: "실전 모의", what: "범위 섞은 모의고사 + 오답 다시", from: at, to: addDays(finalFrom, -1) });
  if (daysLeft >= 1) phases.push({ name: "직전 1주", what: "액기스 · 백지 · 마지막 오답 · 심화", from: finalFrom < today ? today : finalFrom, to: addDays(exam, -1) });
  return { phases, r1End, late, tight, need, daysLeft };
}

/** 기억 지키기 대상: 끝낸 지 1·3·7·14일 된 개념 돌 (doneAt = 돌 이름 → 끝낸 날). */
export function spacedDue(doneAt: Record<string, Record<string, string>>, today: string): { packId: string; key: string }[] {
  const out: { packId: string; key: string }[] = [];
  for (const [packId, map] of Object.entries(doneAt))
    for (const [key, day] of Object.entries(map)) if ((key.startsWith("개념") || key === "개념 설명") && SPACED_DAYS.includes(between(day, today))) out.push({ packId, key });
  return out;
}
