import { describe, expect, it } from "vitest";
import { dday, EXAM_NAMES, setupStep, SUBJECTS } from "@/lib/setup";

const none = { hasBuddy: true, privacyAck: false, groupOk: false, hasKey: false, hasSchedule: false, hasExam: false, hasLevels: false };

describe("setupStep", () => {
  it("goes through the steps in order and resumes at the first unfinished one", () => {
    expect(setupStep({ ...none, hasBuddy: false })).toBe("buddy");
    expect(setupStep(none)).toBe("privacy");
    expect(setupStep({ ...none, hasBuddy: true, privacyAck: true })).toBe("group");
    expect(setupStep({ ...none, hasBuddy: true, privacyAck: true, groupOk: true })).toBe("key");
    expect(setupStep({ ...none, hasBuddy: true, privacyAck: true, groupOk: true, hasKey: true })).toBe("schedule");
    expect(setupStep({ hasBuddy: true, privacyAck: true, groupOk: true, hasKey: true, hasSchedule: true, hasExam: false, hasLevels: false })).toBe("exam");
    expect(setupStep({ hasBuddy: true, privacyAck: true, groupOk: true, hasKey: true, hasSchedule: true, hasExam: true, hasLevels: false })).toBe("level");
    expect(setupStep({ hasBuddy: true, privacyAck: true, groupOk: true, hasKey: true, hasSchedule: true, hasExam: true, hasLevels: true })).toBe("done");
  });

  it("never skips an earlier step even if later data exists", () => {
    expect(setupStep({ hasBuddy: true, privacyAck: true, groupOk: true, hasKey: false, hasSchedule: true, hasExam: true, hasLevels: true })).toBe("key");
  });
});

describe("dday", () => {
  const at = (iso: string) => new Date(iso);

  it("is 0 on the exam day and 1 the day before", () => {
    expect(dday("2026-12-04", at("2026-12-04T10:00:00+09:00"))).toBe(0);
    expect(dday("2026-12-04", at("2026-12-03T10:00:00+09:00"))).toBe(1);
  });

  it("counts 3am as still yesterday (day ends at 4am)", () => {
    expect(dday("2026-12-04", at("2026-12-03T03:00:00+09:00"))).toBe(2);
    expect(dday("2026-12-04", at("2026-12-03T04:00:00+09:00"))).toBe(1);
  });
});

describe("constants", () => {
  it("has the four subjects with their colors", () => {
    expect(SUBJECTS.map((s) => [s.id, s.name, s.color])).toEqual([
      ["english", "영어", "#FF9600"],
      ["korean_history", "한국사", "#CE82FF"],
      ["social", "사회", "#2EC4B6"],
      ["science", "과학", "#FFC800"],
    ]);
  });

  it("has the four exam names", () => {
    expect(EXAM_NAMES).toEqual(["1학기 중간고사", "1학기 기말고사", "2학기 중간고사", "2학기 기말고사"]);
  });
});
