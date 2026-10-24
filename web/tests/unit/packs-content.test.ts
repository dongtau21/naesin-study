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

describe("every pack", () => {
  it("each explanation's '정답 ①…' and ○/✗ match the stored answer", () => {
    const bad: string[] = [];
    for (const s of listPacks()) {
      const p = getPack(s.id)!;
      for (const q of [...p.checks, ...p.practice1, ...p.practice2, ...p.practice3, ...p.deep.questions]) {
        if (q.type === "ox") {
          if (/^[○✗]/.test(q.explanation) && (q.explanation[0] === "○") !== q.answer) bad.push(`${s.id} ${q.source}`);
        } else if ("choices" in q) {
          const m = q.explanation.match(/^정답 ([①②③④⑤⑥⑦])/);
          if (m && "①②③④⑤⑥⑦".indexOf(m[1]) !== q.answer) bad.push(`${s.id} ${q.source}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });
});

describe("science 08", () => {
  it("both 소단원 have a 바로 확인, and 도전 기출 is in deep", () => {
    const p = getPack("science-08")!;
    const parts = packSteps(p).filter((s) => s.kind === "partQuiz").length;
    expect(parts).toBe(2);
    for (let i = 0; i < parts; i++) expect(partQuestions(p, i).length, `part ${i}`).toBeGreaterThan(0);
    expect(p.deep.questions.length).toBe(8);
  });
});

describe("science 09~17", () => {
  it("each 소단원 has a 바로 확인 with questions", () => {
    for (const id of ["science-09", "science-10", "science-11", "science-12", "science-13", "science-14", "science-15", "science-16", "science-17"]) {
      const p = getPack(id)!;
      const parts = packSteps(p).filter((s) => s.kind === "partQuiz").length;
      expect(parts, id).toBe(2);
      for (let i = 0; i < parts; i++) expect(partQuestions(p, i).length, `${id} part ${i}`).toBeGreaterThan(0);
    }
  });
});

describe("science Ⅰ-1 (01·02)", () => {
  it("each 소단원 has a 바로 확인 with questions", () => {
    for (const [id, n] of [["science-01", 3], ["science-02", 2], ["science-03", 2]] as const) {
      const p = getPack(id)!;
      const parts = packSteps(p).filter((s) => s.kind === "partQuiz").length;
      expect(parts, id).toBe(n);
      for (let i = 0; i < parts; i++) expect(partQuestions(p, i).length, `${id} part ${i}`).toBeGreaterThan(0);
    }
  });
});
