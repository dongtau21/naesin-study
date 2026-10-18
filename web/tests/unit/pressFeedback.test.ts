import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installPressFeedback, MIN_HOLD_MS } from "@/components/PressFeedback";

function fire(el: Element, type: string, x = 0, y = 0) {
  el.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0 }));
}

describe("installPressFeedback", () => {
  let uninstall: () => void;
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = `<button id="b"><span id="inner">시작</span></button><button id="off" disabled>x</button><p id="text">글</p>`;
    uninstall = installPressFeedback(document);
  });
  afterEach(() => {
    uninstall();
    vi.useRealTimers();
  });

  it("marks the button under the finger, even from a child, and keeps a quick tap visible", () => {
    const b = document.getElementById("b")!;
    fire(document.getElementById("inner")!, "pointerdown");
    expect(b.hasAttribute("data-pressed")).toBe(true);
    fire(b, "pointerup");
    expect(b.hasAttribute("data-pressed")).toBe(true);
    vi.advanceTimersByTime(MIN_HOLD_MS);
    expect(b.hasAttribute("data-pressed")).toBe(false);
  });

  it("lets go when the finger moves (scrolling) and ignores disabled buttons and plain text", () => {
    const b = document.getElementById("b")!;
    fire(b, "pointerdown", 0, 0);
    fire(b, "pointermove", 0, 30);
    expect(b.hasAttribute("data-pressed")).toBe(false);
    fire(document.getElementById("off")!, "pointerdown");
    expect(document.getElementById("off")!.hasAttribute("data-pressed")).toBe(false);
    fire(document.getElementById("text")!, "pointerdown");
    expect(document.querySelector("[data-pressed]")).toBeNull();
  });
});
