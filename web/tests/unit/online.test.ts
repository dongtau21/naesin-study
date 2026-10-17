import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useOnline } from "@/lib/online";

function setOnline(value: boolean) {
  Object.defineProperty(navigator, "onLine", { value, configurable: true });
  window.dispatchEvent(new Event(value ? "online" : "offline"));
}

beforeEach(() => {
  vi.useFakeTimers();
  Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
});
afterEach(() => vi.useRealTimers());

describe("useOnline", () => {
  it("ignores a drop that recovers within the grace period", () => {
    const { result } = renderHook(() => useOnline(1500));
    act(() => {
      setOnline(false);
      vi.advanceTimersByTime(1000);
      setOnline(true);
      vi.advanceTimersByTime(1000);
    });
    expect(result.current).toBe(true);
  });

  it("reports offline after the grace period", () => {
    const { result } = renderHook(() => useOnline(1500));
    act(() => {
      setOnline(false);
      vi.advanceTimersByTime(1600);
    });
    expect(result.current).toBe(false);
  });

  it("reports online again immediately", () => {
    const { result } = renderHook(() => useOnline(1500));
    act(() => {
      setOnline(false);
      vi.advanceTimersByTime(1600);
    });
    act(() => setOnline(true));
    expect(result.current).toBe(true);
  });
});
