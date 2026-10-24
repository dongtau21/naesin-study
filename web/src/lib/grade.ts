// 내신 계산기 (친구 요청 10-20): 2022 개정 교육과정 5등급 상대평가 — 2025 고1부터.
// 등급 비율 1등급 10% · 2등급 24% · 3등급 32% · 4등급 24% · 5등급 10% (누적 10·34·66·90·100%).
// 규칙으로만 계산한다 (AI 0번). AI 어시스턴트 grade action과 계산기 화면이 같이 쓴다.

export const GRADE_CUTS = [0.1, 0.34, 0.66, 0.9, 1] as const;

/**
 * 석차 → 등급. 동점자는 중간 석차로 계산한다(동석차 수 n이면 석차 + (n-1)/2), 그다음 누적 비율로.
 * rank·students가 이상하면 null.
 */
export function gradeOf(rank: number, students: number, ties = 1): number | null {
  if (!Number.isFinite(rank) || !Number.isFinite(students) || rank < 1 || students < 1 || rank > students || ties < 1) return null;
  const mid = rank + (ties - 1) / 2;
  const pct = mid / students;
  return GRADE_CUTS.findIndex((c) => pct <= c + 1e-9) + 1;
}

/** 그 등급을 받으려면 몇 등 안에 들어야 하는지 (수강자 수 기준, 반올림 없이 내림) */
export function rankFor(grade: number, students: number): number | null {
  if (grade < 1 || grade > 5 || students < 1) return null;
  return Math.max(1, Math.floor(students * GRADE_CUTS[grade - 1]));
}

export type GradeEntry = { subject: string; units: number; grade?: number; rank?: number; students?: number; ties?: number };
export type GradeResult = { rows: { subject: string; units: number; grade: number }[]; average: number | null; units: number };

/** 과목마다 등급(없으면 석차로 계산) × 단위수 → 단위수 가중 평균 등급 (소수 둘째 자리) */
export function averageGrade(entries: GradeEntry[]): GradeResult {
  const rows = entries.flatMap((e) => {
    const g = e.grade && e.grade >= 1 && e.grade <= 5 ? Math.round(e.grade) : e.rank && e.students ? gradeOf(e.rank, e.students, e.ties ?? 1) : null;
    const units = Number.isFinite(e.units) && e.units > 0 ? Math.min(10, e.units) : 0;
    return g && units ? [{ subject: e.subject.slice(0, 20), units, grade: g }] : [];
  });
  const units = rows.reduce((n, r) => n + r.units, 0);
  return { rows, units, average: units ? Math.round((rows.reduce((n, r) => n + r.grade * r.units, 0) / units) * 100) / 100 : null };
}
