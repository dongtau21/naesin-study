import { describe, expect, it } from "vitest";
import { packStages, packSteps, partQuestions } from "@/lib/packSteps";
import { getPack, listPacks } from "@/lib/server/packs";

describe("pack content", () => {
  it("every pack builds stones, and every choice answer points at a real choice", () => {
    for (const s of listPacks()) {
      const p = getPack(s.id)!;
      expect(packStages(packSteps(p)).length, s.id).toBeGreaterThan(3);
      for (const k of ["checks", "practice1", "practice2", "practice3"] as const)
        for (const q of p[k]) if ("choices" in q) expect(q.answer >= 0 && q.answer < q.choices.length, `${s.id} ${k} ${q.source}`).toBe(true);
    }
  });

  it("science 05 has a 바로 확인 for each 소단원", () => {
    const p = getPack("science-05")!;
    const steps = packSteps(p);
    expect(steps.filter((s) => s.kind === "partQuiz").length).toBe(2);
    expect(partQuestions(p, 0).length + partQuestions(p, 1).length).toBeGreaterThan(0);
  });
});

describe("science 06", () => {
  it("every 소단원 has a 바로 확인 with questions", () => {
    const p = getPack("science-06")!;
    const parts = packSteps(p).filter((s) => s.kind === "partQuiz").length;
    expect(parts).toBe(4);
    for (let i = 0; i < parts; i++) expect(partQuestions(p, i).length, `part ${i}`).toBeGreaterThan(0);
  });
});
