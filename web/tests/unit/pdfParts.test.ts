import { describe, expect, it } from "vitest";
import { halve, planParts, PART_ALIGN } from "@/lib/pdfParts";

const MB = 1024 * 1024;

describe("planParts", () => {
  it("cuts a 300MB, 300-page book's range into ≤40MB parts on 10-page boundaries", () => {
    const parts = planParts({ from: 41, to: 160 }, 300 * MB, 300); // 1MB a page → 40 pages a part
    expect(parts).toEqual([
      { from: 41, to: 80 },
      { from: 81, to: 120 },
      { from: 121, to: 160 },
    ]);
  });

  it("small ranges are one part; huge pages still get at least 10 pages", () => {
    expect(planParts({ from: 5, to: 20 }, 10 * MB, 100)).toEqual([{ from: 5, to: 20 }]);
    expect(planParts({ from: 1, to: 25 }, 500 * MB, 100)[0]).toEqual({ from: 1, to: PART_ALIGN });
  });
});

describe("halve", () => {
  it("splits on a 10-page boundary from the part's start", () => {
    expect(halve({ from: 41, to: 80 })).toEqual([
      { from: 41, to: 60 },
      { from: 61, to: 80 },
    ]);
    expect(halve({ from: 1, to: 25 })).toEqual([
      { from: 1, to: 10 },
      { from: 11, to: 25 },
    ]);
    expect(halve({ from: 1, to: 10 })).toBeNull();
  });
});
