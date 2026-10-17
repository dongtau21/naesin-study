import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const signInWithOAuth = vi.fn();
vi.mock("@/lib/supabase/client", () => ({
  createBrowserSupabase: () => ({ auth: { signInWithOAuth } }),
}));

import { LoginScreen } from "@/app/login/LoginScreen";

beforeEach(() => {
  signInWithOAuth.mockReset();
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
});
