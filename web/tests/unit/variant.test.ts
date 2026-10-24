import { describe, expect, it } from "vitest";
import { variantOf } from "@/lib/server/reviewPacks";

describe("틀린 문제 다시 낼 때 (variantOf)", () => {
  const q = { type: "choice" as const, prompt: "p", choices: ["가", "나", "다", "라", "마"], answer: 2, explanation: "정답 ③ 다" };
  it("보기 순서를 섞어도 정답은 같은 보기", () => {
    const v = variantOf(q, "2026-10-24:practice1:3");
    expect(v.type === "choice" && v.choices[v.answer]).toBe("다");
    expect(v.type === "choice" && [...v.choices].sort()).toEqual([...q.choices].sort());
    expect(variantOf(q, "2026-10-24:practice1:3")).toEqual(v);
    expect("explanation" in v && v.explanation).toContain(`정답 ${"①②③④⑤"[v.type === "choice" ? v.answer : 0]}`);
  });
  it("ㄱㄴㄷ 조합 보기와 OX는 그대로", () => {
    const g = { ...q, choices: ["ㄱ", "ㄴ", "ㄱ, ㄷ", "ㄴ, ㄷ", "ㄱ, ㄴ, ㄷ"] };
    expect(variantOf(g, "x")).toBe(g);
    const ox = { type: "ox" as const, prompt: "p", answer: true, explanation: "e" };
    expect(variantOf(ox, "x")).toBe(ox);
  });
});
