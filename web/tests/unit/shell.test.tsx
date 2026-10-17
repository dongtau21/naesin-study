import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

let pathname = "/";
const replace = vi.fn();
const back = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
  useRouter: () => ({ replace, back, push: vi.fn(), refresh: vi.fn() }),
}));
const fetchStatus = vi.fn();
vi.mock("@/lib/profile", () => ({ fetchStatus: (...a: unknown[]) => fetchStatus(...a) }));
vi.mock("@/lib/supabase/client", () => ({ createBrowserSupabase: () => ({}) }));

import { TabBar } from "@/components/TabBar";
import { PushLink } from "@/components/PushLink";
import { StatusWatch } from "@/components/StatusWatch";
import { TopBar } from "@/components/TopBar";
import { isBackSwipe } from "@/lib/swipe";

beforeEach(() => {
  replace.mockReset();
  back.mockReset();
  fetchStatus.mockReset();
  pathname = "/";
});

describe("TabBar", () => {
  it("links the four tabs", () => {
    render(<TabBar />);
    expect(screen.getByRole("link", { name: "홈" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: "카드" })).toHaveAttribute("href", "/cards");
    expect(screen.getByRole("link", { name: "노트" })).toHaveAttribute("href", "/notes");
    expect(screen.getByRole("link", { name: "기록" })).toHaveAttribute("href", "/records");
  });

  it("marks only the current tab", () => {
    pathname = "/cards";
    render(<TabBar />);
    expect(screen.getByRole("link", { name: "카드" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "홈" })).not.toHaveAttribute("aria-current");
  });
});

describe("isBackSwipe", () => {
  it.each([
    [{ x: 10, y: 300 }, { x: 120, y: 310 }, true],
    [{ x: 40, y: 300 }, { x: 200, y: 300 }, false],
    [{ x: 10, y: 300 }, { x: 70, y: 300 }, false],
    [{ x: 10, y: 300 }, { x: 100, y: 255 }, false],
  ])("%o → %o is %s", (start, end, expected) => {
    expect(isBackSwipe(start, end)).toBe(expected);
  });
});

describe("PushLink", () => {
  it("ignores a second tap while the first navigation is starting", async () => {
    const onClick = vi.fn((e: React.MouseEvent) => e.preventDefault());
    render(
      <PushLink href="/settings" onClick={onClick}>
        설정
      </PushLink>,
    );
    await userEvent.dblClick(screen.getByRole("link", { name: "설정" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe("StatusWatch", () => {
  async function comeBack() {
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
  }

  it("sends a paused account to /waiting when the app comes back", async () => {
    fetchStatus.mockResolvedValue("paused");
    render(<StatusWatch />);
    await comeBack();
    expect(replace).toHaveBeenCalledWith("/waiting");
  });

  it("leaves an approved account where it is", async () => {
    fetchStatus.mockResolvedValue("approved");
    render(<StatusWatch />);
    await comeBack();
    expect(replace).not.toHaveBeenCalled();
  });

  it("does not kick anyone out when the status could not be read", async () => {
    fetchStatus.mockResolvedValue(null);
    render(<StatusWatch />);
    await comeBack();
    expect(replace).not.toHaveBeenCalled();
  });
});

describe("TopBar", () => {
  it("shows the school line and a settings link", () => {
    render(<TopBar school="경성고" grade={2} />);
    expect(screen.getByText("경성고 2학년")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "설정" })).toHaveAttribute("href", "/settings");
  });
});
