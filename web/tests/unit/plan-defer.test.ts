import { describe, expect, it } from "vitest";
import { parsePlan, queues } from "@/lib/plan";

const stages = ["개념 설명", "이해 확인", "암기", "실전 1단계"].map((name) => ({ name, key: name }));
const packs = [
  { id: "a", title: "A", subject: "korean_history" as const, stages },
  { id: "b", title: "B", subject: "korean_history" as const, stages },
  { id: "r", title: "R2", subject: "korean_history" as const, stages: [{ name: "2회독", key: "2회독" }], round: 2 as const },
];
const names = (q: ReturnType<typeof queues>) => (q.korean_history ?? []).map((s) => `${s.packId}:${s.name}`);

describe("돌 미루기 (plan.defer)", () => {
  it("pack: 그 단원 맨 뒤로", () => {
    expect(names(queues(packs, () => false, [{ subject: "korean_history", stage: "암기", to: "pack" }]))).toEqual(["a:개념 설명", "a:이해 확인", "a:실전 1단계", "a:암기", "b:개념 설명", "b:이해 확인", "b:실전 1단계", "b:암기", "r:2회독"]);
  });
  it("end: 그 과목 1회독 맨 뒤, 회독 돌 앞으로", () => {
    expect(names(queues(packs, () => false, [{ subject: "korean_history", stage: "암기", to: "end" }]))).toEqual(["a:개념 설명", "a:이해 확인", "a:실전 1단계", "b:개념 설명", "b:이해 확인", "b:실전 1단계", "a:암기", "b:암기", "r:2회독"]);
  });
  it("다른 과목·미루기 없음은 그대로, 저장 형식은 검사", () => {
    expect(names(queues(packs, () => false, [{ subject: "english", stage: "암기", to: "end" }]))[2]).toBe("a:암기");
    expect(parsePlan({ per: { korean_history: 2 }, defer: [{ subject: "korean_history", stage: "암기", to: "pack" }, { subject: "x", stage: "암기", to: "pack" }] })).toEqual({ per: { korean_history: 2 }, defer: [{ subject: "korean_history", stage: "암기", to: "pack" }] });
  });
});
