import { describe, expect, it } from "vitest";
import { cleanConcepts, mergeTrend, nextChunk, pageCountGuess, parsePageRange, PDF_CHUNK, PHOTO_CHUNK } from "@/lib/reading";

describe("nextChunk", () => {
  it("takes up to 4 photos at a time, numbered from 1", () => {
    expect(PHOTO_CHUNK).toBe(4);
    expect(nextChunk({ mime: "image/jpeg", progress: 0, total: 10, range_from: null, range_to: null })).toEqual({ from: 1, to: 4 });
    expect(nextChunk({ mime: "image/jpeg", progress: 8, total: 10, range_from: null, range_to: null })).toEqual({ from: 9, to: 10 });
    expect(nextChunk({ mime: "image/jpeg", progress: 10, total: 10, range_from: null, range_to: null })).toBeNull();
  });

  it("reads only the exam range of a PDF, 10 pages at a time", () => {
    expect(PDF_CHUNK).toBe(10);
    expect(nextChunk({ mime: "application/pdf", progress: 0, total: 53, range_from: 80, range_to: 132 })).toEqual({ from: 80, to: 89 });
    expect(nextChunk({ mime: "application/pdf", progress: 50, total: 53, range_from: 80, range_to: 132 })).toEqual({ from: 130, to: 132 });
  });

  it("reads the whole PDF when no range was given (total = page count)", () => {
    expect(nextChunk({ mime: "application/pdf", progress: 20, total: 24, range_from: null, range_to: null })).toEqual({ from: 21, to: 24 });
  });
});

describe("cleanConcepts", () => {
  it("keeps concepts with evidence inside the chunk and trims long text", () => {
    const out = cleanConcepts(
      [
        { name: "현재완료", summary: "have+p.p.", evidence: "82쪽 3번째 줄", page: 82 },
        { name: "수일치", summary: "x".repeat(700), evidence: "83쪽", page: 83 },
        { name: "근거 없음", summary: "s", evidence: "", page: 84 },
        { name: "범위 밖", summary: "s", evidence: "200쪽", page: 200 },
        { name: "  ", summary: "s", evidence: "85쪽", page: 85 },
        "garbage",
      ],
      { kind: "page", from: 80, to: 89 },
    );
    expect(out.map((c) => c.name)).toEqual(["현재완료", "수일치"]);
    expect(out[1].summary).toHaveLength(600);
  });

  it("drops duplicate names within the same batch", () => {
    const out = cleanConcepts(
      [
        { name: "정조", summary: "a", evidence: "사진 1", photo: 1 },
        { name: "정조", summary: "b", evidence: "사진 2", photo: 2 },
      ],
      { kind: "photo", from: 1, to: 4 },
    );
    expect(out).toHaveLength(1);
  });
});

describe("mergeTrend", () => {
  it("adds up question counts across chunks", () => {
    const a = mergeTrend(null, [
      { type: "essay", concept: "수일치", from_textbook: true },
      { type: "choice", concept: "관계사", from_textbook: false },
    ]);
    const b = mergeTrend(a, [{ type: "choice", concept: "수일치", from_textbook: true }]);
    expect(b).toEqual({ questions: 3, essay: 1, fromTextbook: 2, concepts: { 수일치: 2, 관계사: 1 } });
  });
});

describe("parsePageRange", () => {
  it("finds a page range written as 80~132쪽 or 80-132p", () => {
    expect(parsePageRange("3과~5과, 교과서 80~132쪽")).toEqual({ from: 80, to: 132 });
    expect(parsePageRange("p.12-40")).toEqual({ from: 12, to: 40 });
    expect(parsePageRange("3과~5과")).toBeNull();
    expect(parsePageRange("50~10쪽")).toBeNull();
  });
});

describe("pageCountGuess", () => {
  it("counts page objects in a simple PDF", () => {
    const pdf = new TextEncoder().encode("%PDF-1.4 /Type /Pages /Count 3 /Type /Page /Type /Page /Type /Page");
    expect(pageCountGuess(pdf)).toBe(3);
  });
});
