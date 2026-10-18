import { describe, expect, it } from "vitest";
import { onFailure } from "@/lib/aiLoop";

describe("onFailure", () => {
  it("retries a dropped answer twice, waits out the per-minute limit, stops on the daily limit", () => {
    expect(onFailure(null, 0)).toBe("retry");
    expect(onFailure("failed", 1)).toBe("retry");
    expect(onFailure("failed", 2)).toBe("stop");
    expect(onFailure("rate", 5)).toBe("rate");
    expect(onFailure("quota", 0)).toBe("stop");
    expect(onFailure("nokey", 0)).toBe("stop");
  });
});
