import { describe, expect, it } from "vitest";
import { inRanges, overlaps, parsePageRanges } from "@/lib/pageRanges";

describe("parsePageRanges", () => {
  it("reads separate page intervals however they're written", () => {
    expect(parsePageRanges("24~40쪽, 52~60쪽")).toEqual([{ from: 24, to: 40 }, { from: 52, to: 60 }]);
    expect(parsePageRanges("p.12-30 / 45-50")).toEqual([{ from: 12, to: 30 }, { from: 45, to: 50 }]);
    expect(parsePageRanges("교과서 24쪽부터 40쪽, 72쪽")).toEqual([{ from: 24, to: 40 }, { from: 72, to: 72 }]);
  });

  it("does not take units or chapters for pages", () => {
    expect(parsePageRanges("3과~5과")).toEqual([]);
    expect(parsePageRanges("2단원 전체")).toEqual([]);
    expect(parsePageRanges("")).toEqual([]);
  });
});

describe("inRanges / overlaps", () => {
  const r = [{ from: 24, to: 40 }, { from: 52, to: 60 }];
  it("keeps pages inside any interval, and everything when no pages were given", () => {
    expect(inRanges(30, r)).toBe(true);
    expect(inRanges(45, r)).toBe(false);
    expect(inRanges(null, r)).toBe(true);
    expect(inRanges(45, [])).toBe(true);
    expect(overlaps(41, 50, r)).toBe(false);
    expect(overlaps(35, 44, r)).toBe(true);
  });
});
