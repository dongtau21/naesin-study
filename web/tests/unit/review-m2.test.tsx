import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const addTransitionType = vi.fn();
vi.mock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), addTransitionType: (t: string) => addTransitionType(t) }));

let pathname = "/settings";
const replace = vi.fn();
const back = vi.fn();
vi.mock("next/navigation", () => ({ usePathname: () => pathname, useRouter: () => ({ replace, back, refresh: vi.fn() }) }));
const fetchStatus = vi.fn();
vi.mock("@/lib/profile", () => ({ fetchStatus: (...a: unknown[]) => fetchStatus(...a) }));
const loadPrefs = vi.fn();
const savePrefs = vi.fn();
vi.mock("@/lib/prefs", async (orig) => ({
  ...(await orig<typeof import("@/lib/prefs")>()),
  loadPrefs: (...a: unknown[]) => loadPrefs(...a),
  savePrefs: (...a: unknown[]) => savePrefs(...a),
}));
const setSoundEnabled = vi.fn();
vi.mock("@/lib/sound", () => ({ setSoundEnabled: (v: boolean) => setSoundEnabled(v), playCorrect: vi.fn() }));
vi.mock("@/lib/supabase/client", () => ({ createBrowserSupabase: () => ({ auth: { signOut: vi.fn() } }) }));

import { goBack } from "@/lib/nav";
import { StatusWatch } from "@/components/StatusWatch";
import { TopBar } from "@/components/TopBar";
import { OfflineCover } from "@/components/states/OfflineCover";
import { SettingsScreen } from "@/app/(app)/settings/SettingsScreen";
import AppError from "@/app/(app)/error";

beforeEach(() => {
  [addTransitionType, replace, back, fetchStatus, loadPrefs, savePrefs, setSoundEnabled].forEach((f) => f.mockReset());
  pathname = "/settings";
});

async function comeBack() {
  Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

describe("goBack", () => {
  it("tags the browser's back navigation as nav-back once the popstate arrives", () => {
    Object.defineProperty(window.history, "length", { value: 3, configurable: true });
    goBack({ back, replace });
    expect(back).toHaveBeenCalledTimes(1);
    expect(addTransitionType).not.toHaveBeenCalled();
    window.dispatchEvent(new PopStateEvent("popstate"));
    expect(addTransitionType).toHaveBeenCalledWith("nav-back");
    window.dispatchEvent(new PopStateEvent("popstate"));
    expect(addTransitionType).toHaveBeenCalledTimes(1);
  });

  it("goes home with nav-back when there is no history", () => {
    Object.defineProperty(window.history, "length", { value: 1, configurable: true });
    goBack({ back, replace });
    expect(replace).toHaveBeenCalledWith("/");
    expect(addTransitionType).toHaveBeenCalledWith("nav-back");
  });
});

describe("sound setting follows the account", () => {
  it("re-applies the saved sound setting when the app comes back", async () => {
    fetchStatus.mockResolvedValue("approved");
    loadPrefs.mockResolvedValue({ sound: false, buddy: "hachiware", start: null, placed: false, group: null });
    render(<StatusWatch />);
    await comeBack();
    expect(setSoundEnabled).toHaveBeenCalledWith(false);
  });

  it("applies the fresh setting when Settings opens", () => {
    render(<SettingsScreen me={{ name: null, school: null, grade: null }} prefs={{ sound: false, buddy: "hachiware", start: null, placed: false, group: null }} version="0.1.0" />);
    expect(setSoundEnabled).toHaveBeenCalledWith(false);
  });

  it("ignores a late failure from an older save", async () => {
    let failFirst: (v: { ok: boolean }) => void = () => {};
    savePrefs.mockImplementationOnce(() => new Promise((r) => (failFirst = r))).mockResolvedValueOnce({ ok: true });
    render(<SettingsScreen me={{ name: null, school: null, grade: null }} prefs={{ sound: true, buddy: "hachiware", start: null, placed: false, group: null }} version="0.1.0" />);
    const sw = screen.getByRole("switch", { name: "소리" });
    await userEvent.click(sw);
    await userEvent.click(sw);
    await act(async () => failFirst({ ok: false }));
    expect(screen.queryByText("저장하지 못했어요. 다시 시도해 주세요.")).toBeNull();
  });
});

describe("TopBar without a school", () => {
  it("still offers the settings link", () => {
    render(<TopBar />);
    expect(screen.getByRole("link", { name: "설정" })).toHaveAttribute("href", "/settings");
  });
});

describe("error on a tab screen", () => {
  it("leaves room for the tab bar", () => {
    pathname = "/cards";
    const { container } = render(<AppError error={new Error("x")} retry={vi.fn()} />);
    expect(container.firstElementChild).toHaveAttribute("data-tab-room", "true");
  });
});

describe("OfflineCover", () => {
  it("makes the app underneath unreachable while shown", () => {
    vi.useFakeTimers();
    document.body.innerHTML = '<div data-app-content></div>';
    Object.defineProperty(navigator, "onLine", { value: false, configurable: true });
    render(<OfflineCover />);
    act(() => {
      window.dispatchEvent(new Event("offline"));
      vi.advanceTimersByTime(1600);
    });
    expect(document.querySelector("[data-app-content]")).toHaveAttribute("inert");
    Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    expect(document.querySelector("[data-app-content]")).not.toHaveAttribute("inert");
    vi.useRealTimers();
  });
});
