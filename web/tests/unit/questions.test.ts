import { describe, expect, it } from "vitest";
import { agrees, GENERATION_MIX, validateQuestion } from "@/lib/questions";

describe("validateQuestion", () => {
  it("keeps a well-formed multiple choice question", () => {
    expect(
      validateQuestion({ type: "choice", prompt: " 다음 중 맞는 것은? ", choices: ["a", "b", "c"], answer: 1, explanation: "설명", evidence: "82쪽", difficulty: 1 }),
    ).toEqual({ type: "choice", prompt: "다음 중 맞는 것은?", choices: ["a", "b", "c"], answer: 1, explanation: "설명", evidence: "82쪽", difficulty: 1 });
  });

  it("requires 3 or 5 options and an answer inside them", () => {
    const base = { type: "choice", prompt: "q", explanation: "", evidence: "1쪽", difficulty: 1 };
    expect(validateQuestion({ ...base, choices: ["a", "b"], answer: 0 })).toBeNull();
    expect(validateQuestion({ ...base, choices: ["a", "b", "c", "d"], answer: 0 })).toBeNull();
    expect(validateQuestion({ ...base, choices: ["a", "b", "c"], answer: 3 })).toBeNull();
    expect(validateQuestion({ ...base, choices: ["a", "a", "c"], answer: 0 })).toBeNull();
  });

  it("checks OX answers are booleans", () => {
    expect(validateQuestion({ type: "ox", prompt: "정조는 규장각을 세웠다.", answer: true, evidence: "112쪽", difficulty: 1 })).toMatchObject({ answer: true });
    expect(validateQuestion({ type: "ox", prompt: "x", answer: "O", evidence: "1쪽", difficulty: 1 })).toBeNull();
  });

  it("needs exactly one ___ in a blank question with tiles", () => {
    const ok = { type: "blank", prompt: "The scientists ___ found it.", choices: ["have", "has", "having"], answer: 0, evidence: "3과 4줄", difficulty: 1 };
    expect(validateQuestion(ok)).toMatchObject({ type: "blank" });
    expect(validateQuestion({ ...ok, prompt: "no blank here" })).toBeNull();
    expect(validateQuestion({ ...ok, prompt: "___ and ___" })).toBeNull();
  });

  it("needs grading points for an essay", () => {
    const essay = { type: "essay", prompt: "왜 정조는 규장각을 세웠을까요?", answer: { points: [{ point: "왕권 강화", score: 3 }], model: "모범 답안" }, evidence: "112쪽", difficulty: 3 };
    expect(validateQuestion(essay)).toMatchObject({ type: "essay" });
    expect(validateQuestion({ ...essay, answer: { points: [], model: "x" } })).toBeNull();
  });

  it("refuses questions without evidence, unknown types and bad difficulty", () => {
    expect(validateQuestion({ type: "ox", prompt: "x", answer: true, evidence: "", difficulty: 1 })).toBeNull();
    expect(validateQuestion({ type: "riddle", prompt: "x", answer: true, evidence: "1쪽", difficulty: 1 })).toBeNull();
    expect(validateQuestion({ type: "ox", prompt: "x", answer: true, evidence: "1쪽", difficulty: 9 })).toBeNull();
  });
});

describe("agrees (double check)", () => {
  it("compares the checker's answer with the stated one", () => {
    expect(agrees({ type: "choice", answer: 2 }, 2)).toBe(true);
    expect(agrees({ type: "choice", answer: 2 }, 1)).toBe(false);
    expect(agrees({ type: "ox", answer: false }, false)).toBe(true);
    expect(agrees({ type: "blank", answer: 0 }, 0)).toBe(true);
  });
  it("trusts essays to their grading points (no single right answer)", () => {
    expect(agrees({ type: "essay", answer: { points: [{ point: "p", score: 1 }], model: "m" } }, null)).toBe(true);
  });
});

describe("GENERATION_MIX", () => {
  it("makes 8 questions per concept so a day can have understand, fill and practice", () => {
    expect(GENERATION_MIX.reduce((n, m) => n + m.count, 0)).toBe(8);
  });
});
