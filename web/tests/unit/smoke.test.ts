import { describe, expect, it } from "vitest";
import { metadata } from "@/app/layout";

describe("tooling", () => {
  it("resolves @/ imports into src", () => {
    expect(metadata).toBeDefined();
  });
});
