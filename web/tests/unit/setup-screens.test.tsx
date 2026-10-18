import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn(), back: vi.fn(), refresh: vi.fn() }) }));
const ackPrivacy = vi.fn();
vi.mock("@/lib/setupClient", async (orig) => ({ ...(await orig<typeof import("@/lib/setupClient")>()), ackPrivacy: () => ackPrivacy() }));
vi.mock("@/lib/supabase/client", () => ({ createBrowserSupabase: () => ({}) }));

import { PrivacyScreen } from "@/app/(app)/setup/privacy/PrivacyScreen";
import { KeyScreen } from "@/app/(app)/setup/key/KeyScreen";

beforeEach(() => {
  [push, ackPrivacy].forEach((f) => f.mockReset());
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("PrivacyScreen", () => {
  it("shows the agreed notice and moves on after acknowledging", async () => {
    ackPrivacy.mockResolvedValue({ ok: true });
    render(<PrivacyScreen />);
    expect(screen.getByText(/내 Gemini 키/)).toBeInTheDocument();
    expect(screen.getByText(/기술적으로는 기록에 접근할 수 있어요/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "확인했어요" }));
    expect(push).toHaveBeenCalledWith("/setup/group");
  });

  it("says so when saving fails", async () => {
    ackPrivacy.mockResolvedValue({ ok: false });
    render(<PrivacyScreen />);
    await userEvent.click(screen.getByRole("button", { name: "확인했어요" }));
    expect(await screen.findByText("저장하지 못했어요. 다시 시도해 주세요.")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });
});

describe("KeyScreen", () => {
  function respond(body: unknown, status = 200) {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  it("keeps 연결하기 off until something is pasted", async () => {
    render(<KeyScreen />);
    const connect = screen.getByRole("button", { name: "연결하기" });
    expect(connect).toBeDisabled();
    await userEvent.type(screen.getByLabelText("API 키"), "   ");
    expect(connect).toBeDisabled();
    await userEvent.type(screen.getByLabelText("API 키"), "AIza");
    expect(connect).toBeEnabled();
  });

  it.each([
    ["invalid", "키가 맞지 않아요. 복사한 키를 다시 붙여넣어 주세요."],
    ["quota", "오늘 무료 AI 한도를 다 썼어요. 오후 4~5시쯤 다시 채워져요."],
    ["network", "AI가 응답하지 않아요. 다시 시도해 주세요."],
    ["config", "앱 설정이 덜 됐어요. 관리자에게 알려주세요."],
  ])("shows the fixed message for %s", async (reason, message) => {
    respond({ ok: false, reason });
    render(<KeyScreen />);
    await userEvent.type(screen.getByLabelText("API 키"), "AIzaSyX");
    await userEvent.click(screen.getByRole("button", { name: "연결하기" }));
    expect(await screen.findByText(message)).toBeInTheDocument();
  });

  it("sends one request on a double tap, shows the last 4 and moves on", async () => {
    const fetchMock = respond({ ok: true, last4: "wxyz" });
    render(<KeyScreen />);
    await userEvent.type(screen.getByLabelText("API 키"), "AIzaSyABCDwxyz");
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await userEvent.dblClick(screen.getByRole("button", { name: "연결하기" }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("연결됐어요 …wxyz")).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(push).toHaveBeenCalledWith("/setup/schedule");
  });

  it("hides the key by default and can show it", async () => {
    render(<KeyScreen />);
    const input = screen.getByLabelText("API 키");
    expect(input).toHaveAttribute("data-masked", "true");
    await userEvent.click(screen.getByRole("button", { name: "키 보기" }));
    expect(input).toHaveAttribute("data-masked", "false");
  });

  it("links to AI Studio in a new tab", () => {
    render(<KeyScreen />);
    const link = screen.getByRole("link", { name: "AI Studio 열기" });
    expect(link).toHaveAttribute("href", "https://aistudio.google.com/apikey");
    expect(link).toHaveAttribute("target", "_blank");
  });
});
