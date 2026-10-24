import { describe, expect, it } from "vitest";
import { partialString } from "@/lib/partialJson";

describe("partialString", () => {
  it("reads a string field while it is still arriving", () => {
    expect(partialString('{"reply": "와아…! (그거', "reply")).toBe("와아…! (그거");
    expect(partialString('{\n  "reply": "다 왔어~", "actions": []}', "reply")).toBe("다 왔어~");
  });
  it("is null before the field shows up", () => {
    expect(partialString("", "reply")).toBeNull();
    expect(partialString('{"rep', "reply")).toBeNull();
  });
  it("decodes escapes and stops before a half escape", () => {
    expect(partialString('{"reply": "줄1\\n줄2 \\"따옴\\" \\uAC00', "reply")).toBe('줄1\n줄2 "따옴" 가');
    expect(partialString('{"reply": "끝\\', "reply")).toBe("끝");
    expect(partialString('{"reply": "끝\\uAC', "reply")).toBe("끝");
  });
});
