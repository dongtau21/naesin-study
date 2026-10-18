import type { SubjectId } from "./setup";

/** "내 상태" survey: how it's going in a subject (Duolingo's 5 signal bars). */
export const LEVELS = ["처음 배우는 느낌이에요", "기초가 흔들려요", "수업은 따라가요", "잘하는 편이에요", "자신 있어요"] as const;

export const HABITS = [
  { id: "daily", label: "매일 조금씩 해요", note: "짧게 자주" },
  { id: "cram", label: "시험 전에 몰아서 해요", note: "한 번에 길게" },
  { id: "none", label: "아직 습관이 없어요", note: "이번에 만들어 봐요" },
] as const;
export type Habit = (typeof HABITS)[number]["id"];

export const STARTS = [
  { id: "basics", label: "기초부터 시작하기", note: "범위의 첫 개념부터 차근차근" },
  { id: "placement", label: "내 실력 확인하기", note: "몇 문제 풀고 아는 건 건너뛰어요" },
] as const;
export type Start = (typeof STARTS)[number]["id"];

/** 1·2학년(2025년 입학부터)은 5등급제, 3학년은 9등급제. */
export function gradeScale(schoolYear: number | null | undefined): number {
  return schoolYear === 3 ? 9 : 5;
}

/** Where the lever starts from the study habit: 매일 조금 → 보통, 몰아서 → 괜찮음, 없음 → 피곤(짧게 시작). */
export function defaultCondition(habit: Habit | null | undefined): number {
  return habit === "cram" ? 3 : habit === "none" ? 1 : 2;
}

export type SubjectLevel = { subject: SubjectId; level: number; last_grade: number | null; target_grade: number | null };

/** Validate one subject's answers against the grade scale. */
export function validLevel(raw: unknown, scale: number, subjects: string[]): SubjectLevel | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const grade = (v: unknown) => (v === null || v === undefined ? null : Number.isInteger(v) && (v as number) >= 1 && (v as number) <= scale ? (v as number) : NaN);
  const last = grade(r.last_grade);
  const target = grade(r.target_grade);
  if (typeof r.subject !== "string" || !subjects.includes(r.subject)) return null;
  if (!Number.isInteger(r.level) || (r.level as number) < 0 || (r.level as number) > 4) return null;
  if (Number.isNaN(last) || Number.isNaN(target)) return null;
  return { subject: r.subject as SubjectId, level: r.level as number, last_grade: last, target_grade: target };
}
