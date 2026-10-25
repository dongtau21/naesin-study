import { describe, expect, it } from "vitest";
import { jeongsiFit, type Prediction } from "@/lib/admission";
import { autoSix } from "@/app/(app)/admission/SixCards";

const card = (key: string, fit: Prediction["fit"], chance: number) => ({ univ: key, dept: "", type: "", key, pred: { fit, chance, est: 2, trend: null, sd: 0.3, gap: 0, years: 1 } });

describe("수시 6장 자동 고르기", () => {
  it("안정 2 · 적정 2 · 소신 1 · 도전 1, 위험은 안 씀", () => {
    const cards = [card("a1", "안정", 95), card("a2", "안정", 90), card("a3", "안정", 85), card("b1", "적정", 70), card("b2", "적정", 65), card("c1", "소신", 40), card("d1", "도전", 20), card("x", "위험", 5)];
    expect(autoSix(cards)).toEqual(["a1", "a2", "b1", "b2", "c1", "d1"]);
  });
  it("모자라면 남은 것 중 가능성 높은 순으로 채움", () => {
    expect(autoSix([card("a1", "안정", 95), card("a2", "안정", 90), card("a3", "안정", 85), card("x", "위험", 5)])).toEqual(["a1", "a2", "a3"]);
  });
});

describe("정시 판정 (백분위)", () => {
  it("컷보다 높을수록 가능성·칸이 커짐", () => {
    expect(jeongsiFit(90, 80).fit).toBe("안정");
    expect(jeongsiFit(80, 88).fit).toBe("위험");
    expect(jeongsiFit(84, 84).chance).toBeGreaterThan(50);
    expect(jeongsiFit(90, 80).kan).toBe(9);
    expect(jeongsiFit(80, 88).kan).toBe(1);
  });
});
