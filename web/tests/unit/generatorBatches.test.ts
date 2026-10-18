import { describe, expect, it } from "vitest";
import { candidateBatches } from "@/lib/server/generator";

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
