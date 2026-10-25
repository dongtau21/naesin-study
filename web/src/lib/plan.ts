// 매일 커리큘럼 (docs/superpowers/specs/2026-10-20-daily-plan-design.md): 하루 돌 개수 → 오늘 할 돌, 시험까지 단계 날짜.
// 규칙으로만 계산한다 (AI 한도 0). 홈·분량 막대기·AI 어시스턴트·서버가 같이 쓴다.
import type { PackSubject } from "@/lib/packs";

/**
 * 돌 순서 미루기 (AI 어시스턴트 "한국사 빈칸은 나중에"): 그 과목 팩마다 이 이름으로 시작하는 돌을
 * 그 단원 맨 뒤(pack) 또는 그 과목 1회독 맨 뒤(end)로. 팩 안의 단계 순서·진도는 그대로 — 오늘 할 일 줄만 바뀐다.
 */
export type PlanDefer = { subject: PackSubject; stage: string; to: "pack" | "end" };
/** 과목마다 하루 몇 돌 (0 = 그 과목은 오늘 목록에서 뺌) */
export type PlanPrefs = { per: Partial<Record<PackSubject, number>>; defer?: PlanDefer[] };
/** 분량 막대기 열기 (홈의 📅 분량·업데이트 공지가 보냄) */
export const OPEN_PLAN = "open-plan";
export const DEFAULT_PLAN: PlanPrefs = { per: { english: 2, korean_history: 2, social: 2, science: 2 } };
export const PER_SUBJECT_MAX = 8;
export const perDayOf = (p: PlanPrefs) => Object.values(p.per).reduce((n: number, v) => n + (v ?? 0), 0);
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
  const r = raw as { per?: unknown; perDay?: unknown; weights?: unknown } | null | undefined;
  if (!r) return null;
  const subjects: PackSubject[] = ["english", "korean_history", "social", "science"];
  const per: PlanPrefs["per"] = {};
  if (r.per && typeof r.per === "object") {
    for (const s of subjects) {
      const v = (r.per as Record<string, unknown>)[s];
      if (typeof v === "number") per[s] = Math.max(0, Math.min(PER_SUBJECT_MAX, Math.round(v)));
    }
    if (!Object.keys(per).length) return null;
    const defer = parseDefer((r as { defer?: unknown }).defer);
    return defer.length ? { per, defer } : { per };
  }
  // 예전 형식 { perDay, weights } → 과목마다 나눔
  if (typeof r.perDay !== "number") return null;
  const w = (r.weights as Record<string, number> | undefined) ?? {};
  const sum = subjects.reduce((n, s) => n + (w[s] ?? 1), 0) || 1;
  for (const s of subjects) per[s] = Math.max(0, Math.min(PER_SUBJECT_MAX, Math.round((r.perDay * (w[s] ?? 1)) / sum)));
  return { per };
}

function parseDefer(raw: unknown): PlanDefer[] {
  if (!Array.isArray(raw)) return [];
  const subjects: PackSubject[] = ["english", "korean_history", "social", "science"];
  return raw
    .filter((d): d is PlanDefer => !!d && subjects.includes(d.subject) && typeof d.stage === "string" && d.stage.length > 0 && d.stage.length <= 30 && (d.to === "pack" || d.to === "end"))
    .map((d) => ({ subject: d.subject, stage: d.stage, to: d.to }))
    .slice(0, 12);
}

/** round = 2·3회독 돌 (lib/rounds.ts) — 1회독 남은 돌 셈에선 빠진다 */
export type PlanStone = { packId: string; title: string; subject: PackSubject; k: number; name: string; key: string; round?: 2 | 3; cycle?: string };
type PackLike = { id: string; title: string; subject: PackSubject; stages: { name: string; key: string }[]; round?: 2 | 3; cycle?: string; after?: string[] };

/**
 * 과목마다 아직 안 끝낸 돌 (단원 순서·돌 순서 그대로). 회독 돌은 앞 팩(after)을 다 끝내야 줄을 선다.
 * defer: 미룬 돌은 그 단원 맨 뒤(pack) 또는 그 과목 1회독 맨 뒤·회독 돌 앞(end)으로.
 */
export function queues(packs: PackLike[], isDone: (packId: string, k: number) => boolean, defer: PlanDefer[] = []): Partial<Record<PackSubject, PlanStone[]>> {
  const out: Partial<Record<PackSubject, PlanStone[]>> = {};
  const byId = new Map(packs.map((p) => [p.id, p]));
  const memo = new Map<string, boolean>();
  const complete = (id: string) => {
    if (!memo.has(id)) {
      const p = byId.get(id);
      memo.set(id, !!p && p.stages.every((_, k) => isDone(id, k)));
    }
    return memo.get(id)!;
  };
  const late: Partial<Record<PackSubject, PlanStone[]>> = {};
  for (const p of packs) {
    if (p.after && !p.after.every(complete)) continue;
    const rule = (name: string) => (p.round || p.cycle ? undefined : defer.find((d) => d.subject === p.subject && name.startsWith(d.stage)));
    const tail: PlanStone[] = [];
    p.stages.forEach((s, k) => {
      if (isDone(p.id, k)) return;
      const stone: PlanStone = { packId: p.id, title: p.title, subject: p.subject, k, name: s.name, key: s.key, ...(p.round ? { round: p.round } : {}), ...(p.cycle ? { cycle: p.cycle } : {}) };
      const d = rule(s.name);
      if (d?.to === "pack") tail.push(stone);
      else if (d?.to === "end") (late[p.subject] ??= []).push(stone);
      else (out[p.subject] ??= []).push(stone);
    });
    if (tail.length) (out[p.subject] ??= []).push(...tail);
  }
  for (const s of Object.keys(late) as PackSubject[]) {
    const list = (out[s] ??= []);
    const at = list.findIndex((x) => x.round || x.cycle);
    list.splice(at < 0 ? list.length : at, 0, ...late[s]!);
  }
  return out;
}

/** 1회독 돌만 (회독 · 사이클 돌 뺌) — 1회독 끝 날짜 계산용 */
export const firstRound = (q: Partial<Record<PackSubject, PlanStone[]>>) => Object.fromEntries(Object.entries(q).map(([s, l]) => [s, (l ?? []).filter((x) => !x.round && !x.cycle)])) as Partial<Record<PackSubject, PlanStone[]>>;

/**
 * 오늘 할 돌 n개: 과목마다 (비율 × 남은 돌) 만큼 나눠서, 앞에서부터. 남은 게 없는 과목은 건너뛰고 다른 과목이 채운다.
 * 과목 순서는 섞어서 (영어 → 한국사 → 과학 → 영어 …) 한 과목만 몰아서 하지 않게.
 */
export function pickToday(q: Partial<Record<PackSubject, PlanStone[]>>, plan: PlanPrefs): PlanStone[] {
  // 과목마다 정한 개수만큼 앞에서부터, 순서는 섞어서 (영어 → 한국사 → 과학 → 영어 …)
  const subjects = (Object.keys(q) as PackSubject[]).filter((s) => q[s]!.length && (plan.per[s] ?? 0) > 0);
  const out: PlanStone[] = [];
  for (let round = 0; round < PER_SUBJECT_MAX; round++)
    for (const s of subjects) if (round < Math.min(plan.per[s] ?? 0, q[s]!.length)) out.push(q[s]![round]);
  return out;
}

/** 과목 하나의 1회독 끝 날짜 (남은 돌 ÷ 하루 개수). 0개면 null. */
export function subjectEnd(remaining: number, perDay: number, today: string): string | null {
  if (!remaining) return today;
  if (!perDay) return null;
  return addDays(today, Math.ceil(remaining / perDay) - 1);
}

/** 전체 1회독 끝 = 제일 늦게 끝나는 과목. 쉬는 과목(null)이 있으면 안 끝남. */
export function lastEnd(ends: (string | null)[], today: string): string | null {
  if (ends.some((e) => e === null)) return null;
  return ends.reduce<string>((a, e) => (e! > a ? e! : a), today);
}

/** 쌤 기준(시험 14일 전)까지 끝내려면 하루 몇 돌 */
export function needPerDay(remaining: number, today: string, exam: string): number {
  return Math.ceil(remaining / Math.max(1, between(today, addDays(exam, -14)) + 1));
}

const pct1 = (n: number) => Math.round(n * 10) / 10;
/** 시험까지 띠: 단계마다 시험까지 일수 대비 % (시험 없으면 빈 배열) */
export function bandSegments(phases: Phase[], today: string, exam: string | null): { name: string; pct: number }[] {
  if (!exam) return [];
  const span = Math.max(1, between(today, exam));
  return phases.map((p) => ({ name: p.name, pct: pct1(((between(p.from, p.to) + 1) / span) * 100) }));
}

/** 그날이 끝나는 자리 % (띠 위 표시) */
export function markerPct(day: string, today: string, exam: string): number {
  const span = Math.max(1, between(today, exam));
  return pct1(Math.min(100, Math.max(0, ((between(today, day) + 1) / span) * 100)));
}

/** 오늘 할 돌 중 몇 개 끝냈나 (key = packId#k) */
export function todayStats(keys: string[], isDone: (packId: string, k: number) => boolean): { done: number; total: number; pct: number } {
  const done = keys.filter((key) => {
    const i = key.lastIndexOf("#");
    return isDone(key.slice(0, i), Number(key.slice(i + 1)));
  }).length;
  return { done, total: keys.length, pct: keys.length ? Math.round((done / keys.length) * 100) : 0 };
}

export const addDays = (day: string, n: number) => {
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
export function forecast(remaining: number, total: number, perDay: number, today: string, exam: string | null, r1EndAt?: string): Forecast {
  const r1Days = Math.max(1, Math.ceil(remaining / perDay));
  // 과목마다 따로 끝나면 제일 늦은 과목 날짜(r1EndAt)를 쓴다
  const r1End = !remaining ? today : r1EndAt ?? addDays(today, r1Days - 1);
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
