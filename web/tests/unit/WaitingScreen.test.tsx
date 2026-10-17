import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace, refresh: vi.fn() }) }));
const signOut = vi.fn().mockResolvedValue({ error: null });
vi.mock("@/lib/supabase/client", () => ({ createBrowserSupabase: () => ({ auth: { signOut } }) }));
const fetchStatus = vi.fn();
vi.mock("@/lib/profile", () => ({ fetchStatus: (...a: unknown[]) => fetchStatus(...a) }));

import { WaitingScreen } from "@/app/waiting/WaitingScreen";

beforeEach(() => {
  replace.mockReset();
  fetchStatus.mockReset();
  signOut.mockReset();
  signOut.mockResolvedValue({ error: null });
});

async function becomeVisible() {
  Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

describe("WaitingScreen", () => {
  it("shows the fixed copy", () => {
    render(<WaitingScreen />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("관리자가확인 중이에요");
    expect(screen.getByText("승인되면 바로 시작할 수 있어요.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "로그아웃" })).toBeInTheDocument();
  });

  it("moves home when the app comes back and the account is approved", async () => {
    fetchStatus.mockResolvedValue("approved");
    render(<WaitingScreen />);
    await becomeVisible();
    expect(replace).toHaveBeenCalledWith("/");
  });

  it("stays when still pending", async () => {
    fetchStatus.mockResolvedValue("pending");
    render(<WaitingScreen />);
    await becomeVisible();
    expect(replace).not.toHaveBeenCalled();
  });

  it("logs out and returns to login", async () => {
    render(<WaitingScreen />);
    await userEvent.click(screen.getByRole("button", { name: "로그아웃" }));
    expect(signOut).toHaveBeenCalled();
    expect(replace).toHaveBeenCalledWith("/login");
  });

  it("shows an error and lets you retry when logging out fails", async () => {
    signOut.mockResolvedValue({ error: { message: "offline" } });
    render(<WaitingScreen />);
    await userEvent.click(screen.getByRole("button", { name: "로그아웃" }));
    expect(await screen.findByText("로그아웃하지 못했어요. 다시 시도해 주세요.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "로그아웃" })).toBeEnabled();
    expect(replace).not.toHaveBeenCalled();
  });

  it("also re-checks every 10 seconds while open", async () => {
    vi.useFakeTimers();
    fetchStatus.mockResolvedValue("approved");
    render(<WaitingScreen />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(replace).toHaveBeenCalledWith("/");
    vi.useRealTimers();
  });
});
