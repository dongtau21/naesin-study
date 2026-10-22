import { describe, expect, it } from "vitest";
import { firstRound, queues } from "@/lib/plan";
import { ROUND_ID, roundCount, roundPacks } from "@/lib/rounds";
import type { PackSummary } from "@/lib/server/packs";

const pack = (id: string, n: number): PackSummary => ({ id, subject: "korean_history", book: "", title: id, order: 1, pages: "", lines: 0, questions: 0, stages: Array.from({ length: n }, (_, k) => ({ name: `돌 ${k}`, key: `k${k}`, from: k, to: k })) });

describe("2·3회독 돌", () => {
  it("makes 30% / 20% of a pack's stones, at least one", () => {
    expect(roundCount(10, 2)).toBe(3);
    expect(roundCount(10, 3)).toBe(2);
    expect(roundCount(2, 3)).toBe(1);
    const r = roundPacks([pack("korean_history-2-4", 10)]);
    expect(r.map((p) => p.id)).toEqual(["r2-korean_history-2-4-1", "r2-korean_history-2-4-2", "r2-korean_history-2-4-3", "r3-korean_history-2-4-1", "r3-korean_history-2-4-2"]);
    expect(ROUND_ID.exec("r3-korean_history-2-4-2")?.slice(1)).toEqual(["3", "korean_history-2-4", "2"]);
  });

  it("2회독 lines up only after the pack's 1회독, 3회독 only after its 2회독, and never counts as 1회독", () => {
    const base = [pack("h1", 10)];
    const all = [...base, ...roundPacks(base)];
    const done = new Set<string>();
    const isDone = (id: string, k: number) => done.has(`${id}#${k}`) || done.has(id);
    expect(queues(all, isDone).korean_history!.every((s) => !s.round)).toBe(true);
    for (let k = 0; k < 10; k++) done.add(`h1#${k}`);
    const q = queues(all, isDone);
    expect(q.korean_history!.map((s) => s.packId)).toEqual(["r2-h1-1", "r2-h1-2", "r2-h1-3"]);
    expect(firstRound(q).korean_history).toEqual([]);
    ["r2-h1-1", "r2-h1-2", "r2-h1-3"].forEach((id) => done.add(id));
    expect(queues(all, isDone).korean_history!.map((s) => s.packId)).toEqual(["r3-h1-1", "r3-h1-2"]);
  });
});

describe("회독 돌 내용 (서버)", () => {
  it("builds 2회독 from a slice of the pack's sentences + blanks, 3회독 from 실전 3·심화", async () => {
    const { getReview } = await import("@/lib/server/reviewPacks");
    const me = { supabase: { from: () => ({ select: async () => ({ data: [] }) }) } as never, userId: "u" };
    const r2 = await getReview(me, "r2-korean_history-2-4-1");
    expect(r2?.lines.length).toBeGreaterThan(0);
    expect(r2?.checks.length).toBeGreaterThan(0);
    expect(r2?.cram?.kind).toBe("review");
    const r3 = await getReview(me, "r3-korean_history-2-4-1");
    expect(r3?.checks.length).toBeGreaterThan(0);
    expect(r3?.cram?.verbatim).toBe(true);
    expect(await getReview(me, "r2-nope-1")).toBeNull();
  }, 30_000);
});
