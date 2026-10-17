import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const signInWithOAuth = vi.fn();
let clientBroken = false;
vi.mock("@/lib/supabase/client", () => ({
  createBrowserSupabase: () => {
    if (clientBroken) throw new Error("NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY must be set");
    return { auth: { signInWithOAuth } };
  },
}));

import { LoginScreen } from "@/app/login/LoginScreen";

beforeEach(() => {
  signInWithOAuth.mockReset();
  clientBroken = false;
});

describe("LoginScreen", () => {
  it("shows the fixed copy", () => {
    render(<LoginScreen initialError={false} />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("경성을명문고로");
    expect(screen.getByText("AI가 오늘 할 공부를 정해줘요.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "구글로 계속하기" })).toBeEnabled();
  });

  it("sends one request on a fast double tap and stays disabled", async () => {
    signInWithOAuth.mockReturnValue(new Promise(() => {}));
    render(<LoginScreen initialError={false} />);
    const button = screen.getByRole("button", { name: "구글로 계속하기" });
    await userEvent.dblClick(button);
    expect(signInWithOAuth).toHaveBeenCalledTimes(1);
    expect(button).toBeDisabled();
  });

  it("shows the error and a retry button when the callback failed", () => {
    render(<LoginScreen initialError />);
    expect(screen.getByText("로그인을 마치지 못했어요. 다시 시도해 주세요.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "다시 시도" })).toBeEnabled();
  });

  it("shows the error and re-enables the button when starting login fails", async () => {
    signInWithOAuth.mockResolvedValue({ data: {}, error: { message: "nope" } });
    render(<LoginScreen initialError={false} />);
    await userEvent.click(screen.getByRole("button", { name: "구글로 계속하기" }));
    expect(await screen.findByText("로그인을 마치지 못했어요. 다시 시도해 주세요.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "다시 시도" })).toBeEnabled();
  });

  it("shows the error instead of freezing when the client cannot be created", async () => {
    clientBroken = true;
    render(<LoginScreen initialError={false} />);
    await userEvent.click(screen.getByRole("button", { name: "구글로 계속하기" }));
    expect(await screen.findByText("로그인을 마치지 못했어요. 다시 시도해 주세요.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "다시 시도" })).toBeEnabled();
  });

  it("re-enables the button when the page is restored after backing out of Google", async () => {
    signInWithOAuth.mockResolvedValue({ data: {}, error: null });
    render(<LoginScreen initialError={false} />);
    const button = screen.getByRole("button", { name: "구글로 계속하기" });
    await userEvent.click(button);
    expect(button).toBeDisabled();
    const restored = new Event("pageshow") as Event & { persisted: boolean };
    Object.defineProperty(restored, "persisted", { value: true });
    await act(async () => {
      window.dispatchEvent(restored);
    });
    expect(button).toBeEnabled();
  });
});
