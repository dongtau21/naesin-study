import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace, back: vi.fn(), refresh: vi.fn() }) }));
const signOut = vi.fn();
vi.mock("@/lib/supabase/client", () => ({ createBrowserSupabase: () => ({ auth: { signOut } }) }));
const savePrefs = vi.fn();
vi.mock("@/lib/prefs", async (orig) => ({ ...(await orig<typeof import("@/lib/prefs")>()), savePrefs: (...a: unknown[]) => savePrefs(...a) }));
const setSoundEnabled = vi.fn();
const playCorrect = vi.fn();
vi.mock("@/lib/sound", () => ({ setSoundEnabled: (v: boolean) => setSoundEnabled(v), playCorrect: () => playCorrect() }));

import { SettingsScreen } from "@/app/(app)/settings/SettingsScreen";

const me = { name: "김경성", school: "경성고", grade: 2 };

beforeEach(() => {
  [replace, signOut, savePrefs, setSoundEnabled, playCorrect].forEach((f) => f.mockReset());
  signOut.mockResolvedValue({ error: null });
});

describe("SettingsScreen", () => {
  it("shows the account and version", () => {
    render(<SettingsScreen me={me} prefs={{ sound: true, buddy: "hachiware", start: null, placed: false, group: null }} version="0.1.0" />);
    expect(screen.getByText("김경성")).toBeInTheDocument();
    expect(screen.getByText("경성고")).toBeInTheDocument();
    expect(screen.getByText("2학년")).toBeInTheDocument();
    expect(screen.getByText("0.1.0")).toBeInTheDocument();
  });

  it("turns sound off, applies it at once and saves it", async () => {
    savePrefs.mockResolvedValue({ ok: true });
    render(<SettingsScreen me={me} prefs={{ sound: true, buddy: "hachiware", start: null, placed: false, group: null }} version="0.1.0" />);
    const sw = screen.getByRole("switch", { name: "소리" });
    expect(sw).toHaveAttribute("aria-checked", "true");
    await userEvent.click(sw);
    expect(sw).toHaveAttribute("aria-checked", "false");
    expect(setSoundEnabled).toHaveBeenCalledWith(false);
    expect(savePrefs.mock.calls[0][1]).toEqual({ sound: false, buddy: "hachiware", start: null, placed: false, group: null });
  });

  it("plays the correct sound once when turning sound on", async () => {
    savePrefs.mockResolvedValue({ ok: true });
    render(<SettingsScreen me={me} prefs={{ sound: false, buddy: "hachiware", start: null, placed: false, group: null }} version="0.1.0" />);
    await userEvent.click(screen.getByRole("switch", { name: "소리" }));
    expect(playCorrect).toHaveBeenCalledTimes(1);
  });

  it("keeps the new value but says so when saving fails", async () => {
    savePrefs.mockResolvedValue({ ok: false });
    render(<SettingsScreen me={me} prefs={{ sound: true, buddy: "hachiware", start: null, placed: false, group: null }} version="0.1.0" />);
    await userEvent.click(screen.getByRole("switch", { name: "소리" }));
    expect(await screen.findByText("저장하지 못했어요. 다시 시도해 주세요.")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "소리" })).toHaveAttribute("aria-checked", "false");
  });

  it("logs out to the login screen", async () => {
    render(<SettingsScreen me={me} prefs={{ sound: true, buddy: "hachiware", start: null, placed: false, group: null }} version="0.1.0" />);
    await userEvent.click(screen.getByRole("button", { name: "로그아웃" }));
    expect(replace).toHaveBeenCalledWith("/login");
  });

  it("shows an error when logout fails", async () => {
    signOut.mockResolvedValue({ error: { message: "offline" } });
    render(<SettingsScreen me={me} prefs={{ sound: true, buddy: "hachiware", start: null, placed: false, group: null }} version="0.1.0" />);
    await userEvent.click(screen.getByRole("button", { name: "로그아웃" }));
    expect(await screen.findByText("로그아웃하지 못했어요. 다시 시도해 주세요.")).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });
});
