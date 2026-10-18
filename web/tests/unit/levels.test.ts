import { describe, expect, it } from "vitest";
import { defaultCondition, gradeScale, validLevel } from "@/lib/levels";

describe("levels", () => {
  it("uses 5 grades for 1·2학년 and 9 for 3학년", () => {
    expect([gradeScale(1), gradeScale(2), gradeScale(3), gradeScale(null)]).toEqual([5, 5, 9, 5]);
  });

  it("starts the lever from the study habit", () => {
    expect([defaultCondition("daily"), defaultCondition("cram"), defaultCondition("none"), defaultCondition(null)]).toEqual([2, 3, 1, 2]);
  });

  it("accepts a level with optional grades inside the scale, rejects anything else", () => {
    const subjects = ["english", "science"];
    expect(validLevel({ subject: "english", level: 3, last_grade: 2, target_grade: 1 }, 5, subjects)).toEqual({
      subject: "english",
      level: 3,
      last_grade: 2,
      target_grade: 1,
    });
    expect(validLevel({ subject: "english", level: 0, last_grade: null }, 5, subjects)?.last_grade).toBeNull();
    expect(validLevel({ subject: "english", level: 2, last_grade: 7 }, 5, subjects)).toBeNull();
    expect(validLevel({ subject: "english", level: 2, last_grade: 7 }, 9, subjects)?.last_grade).toBe(7);
    expect(validLevel({ subject: "math", level: 2 }, 5, subjects)).toBeNull();
    expect(validLevel({ subject: "english", level: 5 }, 5, subjects)).toBeNull();
  });
});

import { spread } from "@/lib/server/placement";

describe("placement spread", () => {
  it("picks the start, middle and end of the range", () => {
    expect(spread([1, 2, 3, 4, 5, 6, 7, 8, 9], 3)).toEqual([1, 5, 9]);
    expect(spread([1, 2], 3)).toEqual([1, 2]);
  });
});
