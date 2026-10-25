import { describe, expect, it } from "vitest";
import { EMPTY_SCORES, semesterOf } from "@/lib/admission";
import { applyImport, type ImportRow } from "@/lib/scoreImport";

const row = (x: Partial<ImportRow>): ImportRow => ({ subject: "과목", subjectId: null, units: null, score: null, mean: null, sd: null, grade: null, rank: null, students: null, ach: null, ...x });

describe("성적 가져오기 넣기 (applyImport)", () => {
  it("학기 성적: 그 학기 과목 줄을 통째로, 없는 학기면 새로", () => {
    const s = applyImport(EMPTY_SCORES, "term", [row({ subject: "공통국어1", units: 4, score: 88, mean: 71.2, sd: 14.3, grade: 2, students: 212 })], "1학년 1학기");
    expect(s.terms[0].rows).toEqual([{ subject: "공통국어1", units: 4, rank: undefined, students: 212, grade: 2, score: 88, mean: 71.2, sd: 14.3 }]);
    const t = applyImport(s, "term", [row({ subject: "공통영어2", units: 4, grade: 1 })], "1학년 2학기");
    expect(t.terms.map((x) => x.name)).toEqual(["1학년 1학기", "1학년 2학기"]);
  });
  it("9등급제 등급은 등급 칸에 안 넣음 (석차 · 점수로 다시 계산)", () => {
    const s = applyImport(EMPTY_SCORES, "term", [row({ subject: "국어", grade: 7, score: 60 })], "1학년 1학기");
    expect(s.terms[0].rows[0].grade).toBeUndefined();
  });
  it("중간 → 기말: 같은 과목에 이어서, 평균은 화면에 있을 때만 바꿈", () => {
    const a = applyImport(EMPTY_SCORES, "mid", [row({ subject: "공통영어2", subjectId: "english", score: 84, mean: 62.3, sd: 15 })], "");
    const b = applyImport(a, "final", [row({ subject: "공통영어2", subjectId: "english", score: 90 })], "");
    expect(b.mid).toEqual([{ subject: "english", mid: 84, final: 90, mean: 62.3, sd: 15 }]);
  });
  it("중간 · 기말이 다 있으면 학기 점수와 등급", () => {
    const s = semesterOf({ subject: "english", mid: 84, final: 90, perf: 95, mean: 62.3, sd: 15 })!;
    expect(s.score).toBeCloseTo((84 * 35 + 90 * 35 + 95 * 30) / 100, 1);
    expect(s.grade5).toBe(1);
    expect(semesterOf({ subject: "x", mid: 80 })).toBeNull();
  });
});
