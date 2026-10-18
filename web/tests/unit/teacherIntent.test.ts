import { describe, expect, it } from "vitest";
import { guessKind, guessSubject, kindsFor, materialTitle } from "@/lib/teacherIntent";

describe("teacher intent", () => {
  it("finds the subject in what you typed, only among exam subjects", () => {
    expect(guessSubject("과학에 이 PDF랑 문제집 추가해줘", ["english", "science"])).toBe("science");
    expect(guessSubject("영어 본문 프린트야", ["english", "science"])).toBe("english");
    expect(guessSubject("한국사 필기", ["english", "science"])).toBeNull();
    expect(guessSubject("이거 줄게", ["science"])).toBe("science");
  });

  it("finds the kind; PDFs default to 문제집, photos to 필기; never a kind that can't take the files", () => {
    expect(guessKind("과학 문제집 추가해줘", true)).toBe("workbook");
    expect(guessKind("작년 기출이야", false)).toBe("past_exam");
    expect(guessKind("이거 줄게", true)).toBe("workbook");
    expect(guessKind("이거 줄게", false)).toBe("notes");
    expect(guessKind("교과서 사진", false)).toBe("notes"); // 교과서 is PDF only
    expect(kindsFor(true)).not.toContain("notes");
    expect(kindsFor(false)).not.toContain("textbook");
  });

  it("names the material", () => {
    expect(materialTitle("science", "workbook", new Date("2026-10-18T12:00:00"))).toBe("과학 문제집 10/18");
  });
});
