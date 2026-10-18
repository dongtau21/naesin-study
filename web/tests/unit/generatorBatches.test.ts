import { describe, expect, it } from "vitest";
import { candidateBatches, keepEnough } from "@/lib/server/generator";

describe("candidateBatches", () => {
  it("cuts pending concepts into batches of 3 per material, in order, so a busy batch can be skipped", () => {
    const pending = [
      { id: "a1", material_id: "A" },
      { id: "b1", material_id: "B" },
      { id: "a2", material_id: "A" },
      { id: "a3", material_id: "A" },
      { id: "a4", material_id: "A" },
    ];
    expect(candidateBatches(pending)).toEqual([["a1", "a2", "a3"], ["a4"], ["b1"]]);
  });
});

describe("keepEnough", () => {
  const q = (conceptId: string, type: string) => ({ conceptId, q: { type } });

  it("saves a concept's questions only with 4+ checked ones; an essay alone never counts", () => {
    const kept = [q("A", "ox"), q("A", "ox"), q("A", "choice"), q("A", "blank"), q("A", "essay"), q("B", "essay"), q("B", "ox")];
    const { save, failed } = keepEnough(["A", "B", "C"], kept);
    expect(save.map((s) => s.conceptId)).toEqual(["A", "A", "A", "A", "A"]);
    expect(failed).toEqual(["B", "C"]);
  });
});
