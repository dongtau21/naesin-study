import { describe, expect, it } from "vitest";
import { fillerCount, parseGrade, parseInterview } from "@/lib/interview";

describe("면접 연습", () => {
  it("말버릇 세기", () => {
    expect(fillerCount("음 저는 어 수학을 그 좋아해서 진짜 열심히")).toBe(4);
    expect(fillerCount("저는 수학을 좋아합니다")).toBe(0);
  });
  it("AI 점수는 0~10으로 자르고 총점은 앱이 계산", () => {
    const g = parseGrade({ content: 12, logic: 6, major: 8, delivery: -1, good: "좋아요", fix: "", better: "", follow: "" })!;
    expect([g.content, g.delivery]).toEqual([10, 0]);
    expect(g.total).toBe(60);
  });
  it("저장값 다듬기: 빈 질문 빼고 종류 모르면 대학 공통", () => {
    const iv = parseInterview({ target: "부산대", qs: [{ id: "a", src: "???", q: "왜 지원했나요?", follow: ["x", "y", "z"] }, { id: "b", q: "" }], log: [{ id: "a", total: 120, at: "2026-10-25" }] })!;
    expect(iv.qs).toHaveLength(1);
    expect(iv.qs[0].src).toBe("대학 공통");
    expect(iv.qs[0].follow).toHaveLength(2);
    expect(iv.log[0].total).toBe(100);
  });
});
