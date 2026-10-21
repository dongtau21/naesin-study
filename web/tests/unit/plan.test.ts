import { describe, expect, it } from "vitest";
import { bandSegments, forecast, lastEnd, markerPct, needPerDay, parsePlan, pickToday, subjectEnd, todayStats, type PlanStone } from "@/lib/plan";

const today = "2026-10-21";
const exam = "2026-12-14";
const stone = (subject: PlanStone["subject"], k: number): PlanStone => ({ packId: subject[0] + k, title: "", subject, k, name: "", key: "" });

describe("plan", () => {
  it("reads the old shape and caps each subject at 8", () => {
    expect(parsePlan({ perDay: 9, weights: {} })).toEqual({ per: { english: 2, korean_history: 2, social: 2, science: 2 } });
    expect(parsePlan({ per: { english: 12 } })).toEqual({ per: { english: 8 } });
    expect(parsePlan(null)).toBeNull();
  });

  it("takes each subject's count from the front, taking turns", () => {
    const q = { english: [0, 1, 2].map((k) => stone("english", k)), korean_history: [0, 1, 2, 3, 4, 5].map((k) => stone("korean_history", k)) };
    expect(pickToday(q, { per: { english: 2, korean_history: 3 } }).map((s) => s.packId)).toEqual(["e0", "k0", "e1", "k1", "k2"]);
  });

  it("ends each subject on its own day", () => {
    expect(subjectEnd(54, 3, today)).toBe("2026-11-07");
    expect(subjectEnd(110, 4, today)).toBe("2026-11-17");
    expect(subjectEnd(0, 3, today)).toBe(today);
    expect(subjectEnd(10, 0, today)).toBeNull();
    expect(lastEnd(["2026-11-07", "2026-11-17", "2026-10-25"], today)).toBe("2026-11-17");
    expect(lastEnd(["2026-11-07", null], today)).toBeNull();
  });

  it("lays out the rounds after the last subject ends", () => {
    const f = forecast(174, 174, 9, today, exam, "2026-11-17");
    expect(f.phases.map((p) => [p.name, p.from, p.to])).toEqual([
      ["1회독", today, "2026-11-17"],
      ["2회독", "2026-11-18", "2026-11-23"],
      ["3회독", "2026-11-24", "2026-11-27"],
      ["실전 모의", "2026-11-28", "2026-12-07"],
      ["직전 1주", "2026-12-08", "2026-12-13"],
    ]);
    expect(bandSegments(f.phases, today, exam).map((s) => s.pct)).toEqual([51.9, 11.1, 7.4, 18.5, 11.1]);
    expect(bandSegments(f.phases, today, null)).toEqual([]);
  });

  it("places markers and says how many a day keeps the teacher's line", () => {
    expect(markerPct("2026-11-07", today, exam)).toBe(33.3);
    expect(markerPct("2026-10-25", today, exam)).toBe(9.3);
    expect(needPerDay(110, today, exam)).toBe(3);
    expect(Number.isFinite(markerPct(today, today, today))).toBe(true);
  });

  it("counts today's stones", () => {
    const done = new Set(["a#0", "a#1", "b#0"]);
    expect(todayStats(["a#0", "a#1", "b#0", "b#1", "c#0", "c#1"], (id, k) => done.has(`${id}#${k}`))).toEqual({ done: 3, total: 6, pct: 50 });
    expect(todayStats([], () => true)).toEqual({ done: 0, total: 0, pct: 0 });
  });
});
