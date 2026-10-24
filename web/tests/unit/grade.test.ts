import { describe, expect, it } from "vitest";
import { averageGrade, gradeOf, rankFor } from "@/lib/grade";

describe("내신 5등급 (grade.ts)", () => {
  it("석차 → 등급 (10·34·66·90·100%)", () => {
    expect(gradeOf(10, 100)).toBe(1);
    expect(gradeOf(11, 100)).toBe(2);
    expect(gradeOf(34, 100)).toBe(2);
    expect(gradeOf(35, 100)).toBe(3);
    expect(gradeOf(90, 100)).toBe(4);
    expect(gradeOf(91, 100)).toBe(5);
    expect(gradeOf(12, 120)).toBe(1);
    expect(gradeOf(0, 100)).toBeNull();
    expect(gradeOf(101, 100)).toBeNull();
  });
  it("동점자는 중간 석차로", () => {
    expect(gradeOf(9, 100, 4)).toBe(2); // 9~12등 동점 → 10.5등
  });
  it("목표 등급 석차와 단위수 가중 평균", () => {
    expect(rankFor(1, 120)).toBe(12);
    expect(rankFor(2, 120)).toBe(40);
    const r = averageGrade([{ subject: "영어", units: 4, grade: 1 }, { subject: "한국사", units: 3, rank: 50, students: 120 }, { subject: "과학", units: 3, grade: 9 }]);
    expect(r.rows.map((x) => x.grade)).toEqual([1, 3]);
    expect(r.average).toBe(1.86);
  });
});
