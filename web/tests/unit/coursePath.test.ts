import { describe, expect, it } from "vitest";
import { coursePath, openingSubject, UNIT_SIZE, type CourseConcept } from "@/lib/coursePath";
import type { Stone } from "@/lib/planner";

const c = (i: number, over: Partial<CourseConcept> = {}): CourseConcept => ({
  id: `c${i}`,
  name: `개념${i}`,
  subject: "english",
  order: i,
  state: "new",
  material_id: "m1",
  material: "교과서",
  page: 10 + i,
  photo: null,
  ...over,
});
const stone = (id: string, ids: string[], over: Partial<Stone> = {}): Stone => ({ id, stage: "fill", subject: "english", title: "", concept_ids: ids, question_ids: [], status: "todo", ...over });

describe("coursePath", () => {
  it("cuts a material into units and pairs concepts into stones with their state", () => {
    const list = Array.from({ length: UNIT_SIZE + 2 }, (_, i) => c(i, { state: i < 2 ? "known" : i === 2 ? "learning" : "new" }));
    const units = coursePath(list, [], "english");
    expect(units).toHaveLength(2);
    expect(units[0].sub).toBe("10~17쪽 · 개념 8개");
    expect(units[0].nodes.map((n) => (n.kind === "group" ? n.state : n.kind))).toEqual(["done", "partial", "locked", "locked"]);
    expect(units[1].total).toBe(2);
  });

  it("puts today's stones where their concepts are, once each, in plan order", () => {
    const list = [c(0, { state: "known" }), c(1, { state: "known" }), c(2), c(3), c(4), c(5)];
    const stones = [stone("a", ["c2", "c3"], { status: "done" }), stone("b", ["c2", "c3"]), stone("x", ["c9"], { subject: "science" })];
    const nodes = coursePath(list, stones, "english")[0].nodes;
    expect(nodes.map((n) => n.key)).toEqual(["c0,c1", "a", "b", "c4,c5"]);
    const b = nodes[2];
    expect(b.kind === "stone" && b.index).toBe(1);
  });

  it("a new material starts a new unit; other subjects are left out", () => {
    const list = [c(0), c(1, { material_id: "m2", material: "프린트", page: null, photo: 3 }), c(2, { subject: "science" })];
    const units = coursePath(list, [], "english");
    expect(units.map((u) => [u.title, u.sub])).toEqual([
      ["교과서", "10쪽 · 개념 1개"],
      ["프린트", "사진 3 · 개념 1개"],
    ]);
  });

  it("a stone whose concepts aren't listed still shows, first", () => {
    const units = coursePath([c(0)], [stone("z", ["gone"])], "english");
    expect(units[0].title).toBe("오늘 할 것");
    expect(units[0].nodes[0].key).toBe("z");
  });

  it("opens on the subject of the stone to do now", () => {
    const stones = [stone("a", [], { status: "done" }), stone("b", [], { subject: "science" })];
    expect(openingSubject(["english", "science"], stones)).toBe("science");
    expect(openingSubject(["english", "science"], [])).toBe("english");
    expect(openingSubject([], [])).toBeNull();
  });
});
