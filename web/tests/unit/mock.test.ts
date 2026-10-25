import { describe, expect, it } from "vitest";
import { gradeOf, parseCuts, pctOf, toNext } from "@/lib/mock";

const cut = { name: "국어", max: 100, cuts: [92, 85, 76, 65, 52, 40, 30, 20], src: 1 };

describe("모의고사 채점", () => {
  it("상대평가 등급 · 추정 백분위 · 다음 등급까지", () => {
    expect(gradeOf("국어", 93, cut)).toBe(1);
    expect(gradeOf("국어", 88, cut)).toBe(2);
    expect(gradeOf("국어", 10, cut)).toBe(9);
    expect(pctOf("국어", 88, cut)).toBe(92); // 상위 4 + 7×(92−88)/(92−85) = 8%
    expect(pctOf("국어", 100, cut)).toBe(100);
    expect(toNext("국어", 88, cut)).toBe(4);
    expect(toNext("국어", 95, cut)).toBeNull();
  });
  it("절대평가: 영어 90 = 1등급, 한국사 40 = 1등급, 백분위 없음", () => {
    expect(gradeOf("영어", 90, undefined)).toBe(1);
    expect(gradeOf("영어", 89, undefined)).toBe(2);
    expect(gradeOf("한국사", 40, undefined)).toBe(1);
    expect(gradeOf("한국사", 39, undefined)).toBe(2);
    expect(pctOf("영어", 95, undefined)).toBeNull();
    expect(toNext("영어", 84, undefined)).toBe(6);
  });
  it("등급컷 표는 8개 · 내려가는 순서만", () => {
    expect(parseCuts([cut, { name: "수학", cuts: [90, 95, 80, 70, 60, 50, 40, 30] }, { name: "x", cuts: [1, 2] }])).toHaveLength(1);
  });
});
