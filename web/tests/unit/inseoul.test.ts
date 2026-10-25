import { describe, expect, it } from "vitest";
import { fit5, likeFit } from "@/lib/admission";
import { inseoulUnivs, searchInseoul } from "@/lib/server/inseoul";

describe("인서울 자료집 (2026 입결 + 5등급 환산)", () => {
  it("줄임말 · '대학교' 빼고도 찾음", () => {
    expect(inseoulUnivs("건대")).toEqual(["건국대학교"]);
    expect(inseoulUnivs("건국대학교")).toEqual(["건국대학교"]);
    expect(inseoulUnivs("연대")).toContain("연세대학교");
    expect(inseoulUnivs("부산대")).toEqual([]);
  });
  it("대학 + 학과 + 전형", () => {
    const r = searchInseoul({ univ: "건대", dept: "컴공", kind: "교과" });
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((x) => x.u === "건국대학교" && x.d.includes("컴퓨터") && x.k === "교과")).toBe(true);
  });
  it("학과만 넣으면 41개 대학 전체에서 컷 순", () => {
    const r = searchInseoul({ dept: "수학교육" });
    expect(new Set(r.map((x) => x.u)).size).toBeGreaterThan(5);
    expect(r.map((x) => x.g9)).toEqual([...r.map((x) => x.g9)].sort((a, b) => a - b));
  });
});

describe("5등급 판정 (보수 ~ 낙관 50% 컷)", () => {
  it("컷 가운데면 50% 언저리, 여유 있으면 안정, 모자라면 위험", () => {
    expect(fit5(1.885, 1.77, 2.0).chance).toBe(50);
    expect(fit5(1.4, 1.77, 2.0).fit).toBe("안정");
    expect(fit5(2.6, 1.77, 2.0).fit).toBe("위험");
  });
  it("관심 대학: 5등급 값이 있으면 그걸로", () => {
    expect(likeFit({ univ: "a", dept: "b", type: "c", s5: 1.77, o5: 2.0 }, 1.885)!.chance).toBe(50);
    expect(likeFit({ univ: "a", dept: "b", type: "c" }, 2)).toBeNull();
  });
});
