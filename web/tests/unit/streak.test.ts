import { describe, expect, it } from "vitest";
import { bestStreak, buildDays, dayMark, streakChange, streakOf, weekOf, type StudyDay } from "@/lib/streak";
import { streakHint, minutesText } from "@/app/(app)/records/RecordsView";

const day = (date: string, minutes: number, done = 0, total = 0): StudyDay => ({ date, minutes, done, total });
const map = (...d: StudyDay[]) => new Map(d.map((x) => [x.date, x]));

describe("streak", () => {
  it("15 minutes keeps the day; finishing every stone counts even if shorter (완주)", () => {
    expect(dayMark(day("2026-10-18", 15))).toBe("kept");
    expect(dayMark(day("2026-10-18", 14))).toBe("some");
    expect(dayMark(day("2026-10-18", 6, 2, 2))).toBe("complete");
    expect(dayMark(day("2026-10-18", 0, 0, 3))).toBe("none");
    expect(dayMark(undefined)).toBe("none");
  });

  it("today not done yet doesn't break the streak; a missed day does", () => {
    const days = map(day("2026-10-15", 20), day("2026-10-16", 20), day("2026-10-17", 30), day("2026-10-18", 3));
    expect(streakOf(days, "2026-10-18")).toEqual({ count: 3, today: false });
    days.set("2026-10-18", day("2026-10-18", 16));
    expect(streakOf(days, "2026-10-18")).toEqual({ count: 4, today: true });
    expect(streakOf(days, "2026-10-20")).toEqual({ count: 0, today: false });
  });

  it("builds days from answers (ms) and plans (stones done)", () => {
    const days = buildDays(
      [
        { study_date: "2026-10-18", ms: 10 * 60_000 },
        { study_date: "2026-10-18", ms: 5 * 60_000 + 59_000 },
      ],
      [{ study_date: "2026-10-18", stones: [{ status: "done" }, { status: "todo" }] }, { study_date: "2026-10-17", stones: "bad" }],
    );
    expect(days.get("2026-10-18")).toEqual({ date: "2026-10-18", minutes: 15, done: 1, total: 2 });
    expect(days.get("2026-10-17")).toEqual({ date: "2026-10-17", minutes: 0, done: 0, total: 0 });
  });

  it("best run across gaps", () => {
    expect(bestStreak(map(day("2026-10-01", 20), day("2026-10-02", 20), day("2026-10-04", 20), day("2026-10-05", 20), day("2026-10-06", 20)))).toBe(3);
    expect(bestStreak(new Map())).toBe(0);
  });

  it("week runs Monday to Sunday and marks today/future", () => {
    const week = weekOf(map(day("2026-10-12", 20)), "2026-10-14"); // a Wednesday
    expect(week.map((d) => d.label).join("")).toBe("월화수목금토일");
    expect(week[0]).toMatchObject({ date: "2026-10-12", mark: "kept" });
    expect(week[2]).toMatchObject({ today: true, future: false });
    expect(week[6]).toMatchObject({ date: "2026-10-18", future: true });
    // Sunday is the last day of its own week
    expect(weekOf(new Map(), "2026-10-18")[6].today).toBe(true);
  });

  it("knows when a save just kept the streak or finished the day", () => {
    expect(streakChange(day("d", 10, 1, 3), day("d", 16, 2, 3))).toEqual({ justKept: true, justCompleted: false });
    expect(streakChange(day("d", 20, 2, 3), day("d", 25, 3, 3))).toEqual({ justKept: false, justCompleted: true });
    expect(streakChange(day("d", 5, 0, 1), day("d", 8, 1, 1))).toEqual({ justKept: true, justCompleted: true });
    expect(streakChange(day("d", 20, 1, 3), day("d", 25, 2, 3))).toEqual({ justKept: false, justCompleted: false });
  });

  it("the records hint says what's left today", () => {
    const base = { streak: { count: 0, today: false }, today: day("d", 0) };
    expect(streakHint(base)).toBe("15분 공부하면 불꽃이 켜져요");
    expect(streakHint({ ...base, today: day("d", 9) })).toBe("6분만 더 하면 불꽃이 켜져요");
    expect(streakHint({ streak: { count: 4, today: false }, today: day("d", 0) })).toBe("오늘 15분 하면 5일이 돼요");
    expect(streakHint({ streak: { count: 4, today: true }, today: day("d", 20, 1, 3) })).toBe("오늘도 불꽃을 지켰어요");
    expect(streakHint({ streak: { count: 4, today: true }, today: day("d", 9, 3, 3) })).toBe("오늘 완주! 불꽃이 켜졌어요");
    expect(minutesText(45)).toBe("45분");
    expect(minutesText(120)).toBe("2시간");
    expect(minutesText(135)).toBe("2시간 15분");
  });
});
