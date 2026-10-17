import { describe, expect, it } from "vitest";
import { keyboardInset } from "@/lib/keyboard";

describe("keyboardInset", () => {
  it("is 0 when the keyboard is closed", () => {
    expect(keyboardInset(844, { height: 844, offsetTop: 0 })).toBe(0);
  });

  it("is the height the keyboard covers", () => {
    expect(keyboardInset(844, { height: 508, offsetTop: 0 })).toBe(336);
  });

  it("accounts for the visual viewport scrolling", () => {
    expect(keyboardInset(844, { height: 508, offsetTop: 40 })).toBe(296);
  });

  it("never goes negative", () => {
    expect(keyboardInset(800, { height: 844, offsetTop: 0 })).toBe(0);
  });
});
