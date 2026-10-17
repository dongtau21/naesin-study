import { act, render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AppHeight, APP_HEIGHT_SCRIPT } from "@/components/AppHeight";

describe("app height", () => {
  it("uses the visible height, not 100dvh (iOS home-screen apps report dvh including the status bar)", () => {
    Object.defineProperty(window, "innerHeight", { value: 812, configurable: true });
    render(<AppHeight />);
    expect(document.documentElement.style.getPropertyValue("--app-h")).toBe("812px");
  });

  it("follows rotation and resizes", () => {
    render(<AppHeight />);
    Object.defineProperty(window, "innerHeight", { value: 600, configurable: true });
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    expect(document.documentElement.style.getPropertyValue("--app-h")).toBe("600px");
  });

  it("ships an inline script so the first paint already has the right height", () => {
    document.documentElement.style.removeProperty("--app-h");
    Object.defineProperty(window, "innerHeight", { value: 700, configurable: true });
    new Function(APP_HEIGHT_SCRIPT)();
    expect(document.documentElement.style.getPropertyValue("--app-h")).toBe("700px");
  });
});
