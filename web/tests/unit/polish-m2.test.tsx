import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Splash } from "@/components/Splash";
import { checkForUpdate, setStudying } from "@/lib/update";
import { routeFor } from "@/lib/routing";
import { TopBar } from "@/components/TopBar";

beforeEach(() => {
  vi.useFakeTimers();
  sessionStorage.clear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  setStudying(false);
});

describe("Splash", () => {
  it("shows the launch screen once and leaves after 2.8s + the zoom-out", () => {
    render(<Splash />);
    expect(screen.getByTestId("splash")).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(2800 + 380);
    });
    expect(screen.queryByTestId("splash")).toBeNull();
  });

  it("does not show again within the same launch", () => {
    sessionStorage.setItem("splash-shown", "1");
    render(<Splash />);
    act(() => {
      vi.advanceTimersByTime(0);
    });
    expect(screen.queryByTestId("splash")).toBeNull();
  });
});

describe("checkForUpdate", () => {
  it("reloads when the server runs a newer build", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ build: "new" }) }));
    const reload = vi.fn();
    expect(await checkForUpdate("old", reload)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("stays when the build is the same", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ build: "same" }) }));
    const reload = vi.fn();
    expect(await checkForUpdate("same", reload)).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });

  it("never reloads in the middle of studying", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ build: "new" }) }));
    const reload = vi.fn();
    setStudying(true);
    expect(await checkForUpdate("old", reload)).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });

  it("stays put when the version check fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    const reload = vi.fn();
    expect(await checkForUpdate("old", reload)).toBe(false);
  });
});

describe("version endpoint", () => {
  it("is reachable without login", () => {
    expect(routeFor({ signedIn: false }, "/api/version")).toBeNull();
  });
});

describe("TopBar placeholder", () => {
  it("shows the settings button before the profile arrives", () => {
    render(<TopBar />);
    expect(screen.getByRole("link", { name: "설정" })).toBeInTheDocument();
  });
});
