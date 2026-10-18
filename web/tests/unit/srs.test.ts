import { describe, expect, it } from "vitest";
import { addDays, review, STRENGTH } from "@/lib/srs";

describe("review (spaced repetition)", () => {
  it("알아 pushes the card out: 1 → 3 → 8 → 20 days (normal strength)", () => {
    let c = { interval_days: 1, reps: 0, lapses: 0, stuck: false };
    const days: number[] = [];
    for (let i = 0; i < 4; i++) {
      c = review(c, true, "2026-10-18");
      days.push(c.interval_days);
    }
    expect(days).toEqual([3, 8, 20, 50]);
  });

  it("몰라 brings it back tomorrow and counts a lapse", () => {
    const c = review({ interval_days: 20, reps: 4, lapses: 0, stuck: false }, false, "2026-10-18");
    expect(c).toMatchObject({ interval_days: 1, due: "2026-10-19", lapses: 1 });
  });

  it("stuck cards grow more slowly until they're solid", () => {
    const c = review({ interval_days: 3, reps: 1, lapses: 1, stuck: true }, true, "2026-10-18");
    expect(c.interval_days).toBe(5);
  });

  it("never schedules past the exam: caps at the day before", () => {
    const c = review({ interval_days: 20, reps: 4, lapses: 0, stuck: false }, true, "2026-10-18", "2026-11-01");
    expect(c.due).toBe("2026-10-31");
  });

  it("strength settings scale the gaps", () => {
    expect(review({ interval_days: 1, reps: 0, lapses: 0, stuck: false }, true, "2026-10-18", null, STRENGTH.loose).interval_days).toBe(4);
    expect(review({ interval_days: 1, reps: 0, lapses: 0, stuck: false }, true, "2026-10-18", null, STRENGTH.tight).interval_days).toBe(2);
  });

  it("adds days across months", () => {
    expect(addDays("2026-10-30", 3)).toBe("2026-11-02");
  });
});
