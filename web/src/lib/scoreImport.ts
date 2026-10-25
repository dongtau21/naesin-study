// 성적 가져오기 (학교 앱 캡처 → AI가 읽은 표 → 미리보기에서 고른 것만 넣기). 넣는 규칙은 여기 (화면 · 테스트 같이 씀).
import type { MidScore, ScoreRow, Scores } from "./admission";

export type ImportKind = "term" | "mid" | "final";
export const KIND_NAME: Record<ImportKind, string> = { term: "학기 성적 (총합)", mid: "중간고사", final: "기말고사" };

/** 학교 앱 성적 화면에서 읽은 한 과목 */
export type ImportRow = {
  subject: string;
  /** 앱 과목(영어·한국사·사회·과학)과 같은 과목이면 그 id, 아니면 null */
  subjectId: string | null;
  units: number | null;
  score: number | null;
  mean: number | null;
  sd: number | null;
  grade: number | null;
  rank: number | null;
  students: number | null;
  ach: string | null;
};
export type ScoreImport = { kind: ImportKind; year: number | null; semester: number | null; rows: ImportRow[]; note: string };

const v = (x: number | null) => (x === null ? undefined : x);

/**
 * 고른 줄을 성적표에 넣는다.
 *  term  → 그 학기(termName) 과목 줄을 통째로 바꿈 (없으면 학기를 새로 만듦)
 *  mid   → 과목마다 중간 점수 (+ 평균 · 표준편차)
 *  final → 과목마다 기말 점수 (평균 · 표준편차는 화면에 있을 때만 바꿈)
 */
export function applyImport(scores: Scores, kind: ImportKind, rows: ImportRow[], termName: string): Scores {
  if (kind === "term") {
    const next: ScoreRow[] = rows.map((r) => ({
      subject: r.subject.slice(0, 20),
      units: r.units ?? 4,
      rank: v(r.rank),
      students: v(r.students),
      // 5등급제 칸에는 1~5만 (9등급제 등급은 석차 · 점수로 다시 계산되게 비워 둠)
      grade: r.grade !== null && r.grade <= 5 && !r.rank ? r.grade : undefined,
      score: v(r.score),
      mean: v(r.mean),
      sd: v(r.sd),
    }));
    const at = scores.terms.findIndex((t) => t.name === termName);
    const terms = at >= 0 ? scores.terms.map((t, i) => (i === at ? { ...t, rows: next } : t)) : [...scores.terms, { id: `t${scores.terms.length + 1}-${Date.now() % 10000}`, name: termName, rows: next }].slice(0, 8);
    return { ...scores, terms };
  }
  const mid = [...scores.mid];
  for (const r of rows) {
    if (r.score === null) continue;
    const key = r.subjectId ?? r.subject.slice(0, 30);
    const i = mid.findIndex((m) => m.subject === key);
    const prev: MidScore = i >= 0 ? mid[i] : { subject: key };
    const m: MidScore = { ...prev, [kind]: r.score, mean: r.mean ?? prev.mean, sd: r.sd ?? prev.sd };
    if (i >= 0) mid[i] = m;
    else mid.push(m);
  }
  return { ...scores, mid: mid.slice(0, 24) };
}
