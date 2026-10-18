import { describe, expect, it } from "vitest";
import { conceptStateAfter, fillBlank, gradeObjective, lessonResult, nextQueue, typeLabel } from "@/lib/lesson";

describe("gradeObjective", () => {
  it("checks OX, choice and blank answers", () => {
    expect(gradeObjective({ type: "ox", answer: true }, true)).toBe(true);
    expect(gradeObjective({ type: "ox", answer: true }, false)).toBe(false);
    expect(gradeObjective({ type: "choice", answer: 2 }, 2)).toBe(true);
    expect(gradeObjective({ type: "blank", answer: 0 }, 1)).toBe(false);
  });
});

describe("nextQueue", () => {
  it("moves on after a right answer and repeats a wrong one once at the end", () => {
    expect(nextQueue(["a", "b", "c"], true, new Set())).toEqual(["b", "c"]);
    const retried = new Set<string>();
    const q = nextQueue(["a", "b", "c"], false, retried);
    expect(q).toEqual(["b", "c", "a"]);
    expect(retried.has("a")).toBe(true);
    // wrong again on the retry: no third time
    expect(nextQueue(["a"], false, retried)).toEqual([]);
  });
});

describe("lessonResult", () => {
  it("counts first tries for accuracy, the best streak and the time", () => {
    const r = lessonResult([
      { id: "a", correct: true, ms: 4000, retry: false },
      { id: "b", correct: false, ms: 6000, retry: false },
      { id: "c", correct: true, ms: 3000, retry: false },
      { id: "d", correct: true, ms: 3000, retry: false },
      { id: "b", correct: true, ms: 2000, retry: true },
    ]);
    expect(r).toEqual({ accuracy: 75, seconds: 18, bestStreak: 3, wrongIds: ["b"] });
  });
});

describe("conceptStateAfter", () => {
  it("learning after any stone; known after practice at 80%+", () => {
    expect(conceptStateAfter("understand", 100)).toBe("learning");
    expect(conceptStateAfter("practice", 79)).toBe("learning");
    expect(conceptStateAfter("practice", 80)).toBe("known");
  });
});

describe("helpers", () => {
  it("names question types the way the screen shows them", () => {
    expect(typeLabel("ox")).toBe("O / X");
    expect(typeLabel("blank")).toBe("빈칸 채우기");
  });

  it("splits a blank prompt around ___", () => {
    expect(fillBlank("The cat ___ on the mat.")).toEqual(["The cat ", " on the mat."]);
  });
});

import { lessonOrder } from "@/lib/lesson";
describe("lessonOrder", () => {
  it("explains each concept before its questions, then asks to say one in my own words", () => {
    const qs = [
      { id: "q1", concept_id: "b", type: "choice" as const },
      { id: "q2", concept_id: "a", type: "ox" as const },
      { id: "q3", concept_id: "b", type: "blank" as const },
      { id: "q4", concept_id: "z", type: "ox" as const },
    ];
    // a guesses its OX first (pre:q2), b has no OX so goes straight to its card
    expect(lessonOrder(qs, [{ concept_id: "a" }, { concept_id: "b" }])).toEqual(["pre:q2", "card:a", "q2", "card:b", "q1", "q3", "q4", "say:a"]);
    expect(lessonOrder(qs, [])).toEqual(["q1", "q2", "q3", "q4"]);
  });
});
