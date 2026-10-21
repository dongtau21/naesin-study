import { describe, expect, it } from "vitest";
import { catchUpStones } from "@/lib/friends";

describe("catchUpStones", () => {
  it("turns a score gap into stones (one stone ≈ 28 points)", () => {
    expect(catchUpStones(120)).toBe(5);
    expect(catchUpStones(1)).toBe(1);
    expect(catchUpStones(28)).toBe(1);
    expect(catchUpStones(0)).toBe(0);
    expect(catchUpStones(-5)).toBe(0);
  });
});
