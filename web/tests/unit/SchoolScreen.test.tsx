import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace, refresh: vi.fn() }) }));
vi.mock("@/lib/supabase/client", () => ({ createBrowserSupabase: () => ({}) }));
const saveSchool = vi.fn();
vi.mock("@/lib/profile", () => ({ SCHOOL_MAX: 40, saveSchool: (...a: unknown[]) => saveSchool(...a) }));

import { SchoolScreen } from "@/app/onboarding/school/SchoolScreen";

beforeEach(() => {
  replace.mockReset();
  saveSchool.mockReset();
});

describe("SchoolScreen", () => {
  it("asks the question with 경성고 prefilled", () => {
    render(<SchoolScreen />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("어느 학교몇 학년이에요?");
    expect(screen.getByLabelText("학교")).toHaveValue("경성고");
  });

  it("keeps 다음 disabled until a grade is chosen", async () => {
    render(<SchoolScreen />);
    const next = screen.getByRole("button", { name: "다음" });
    expect(next).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "2학년" }));
    expect(screen.getByRole("button", { name: "2학년" })).toHaveAttribute("aria-pressed", "true");
    expect(next).toBeEnabled();
  });

  it("keeps 다음 disabled when the school name is blank", async () => {
    render(<SchoolScreen />);
    await userEvent.click(screen.getByRole("button", { name: "1학년" }));
    await userEvent.clear(screen.getByLabelText("학교"));
    expect(screen.getByRole("button", { name: "다음" })).toBeDisabled();
  });

  it("saves once on a double tap and moves on", async () => {
    saveSchool.mockResolvedValue({ ok: true });
    render(<SchoolScreen />);
    await userEvent.click(screen.getByRole("button", { name: "3학년" }));
    await userEvent.dblClick(screen.getByRole("button", { name: "다음" }));
    expect(saveSchool).toHaveBeenCalledTimes(1);
    expect(saveSchool.mock.calls[0][1]).toEqual({ school: "경성고", grade: 3 });
    expect(replace).toHaveBeenCalledWith("/");
  });

  it("shows an error and lets you retry when saving fails", async () => {
    saveSchool.mockResolvedValue({ ok: false });
    render(<SchoolScreen />);
    await userEvent.click(screen.getByRole("button", { name: "2학년" }));
    await userEvent.click(screen.getByRole("button", { name: "다음" }));
    expect(await screen.findByText("저장하지 못했어요. 다시 시도해 주세요.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "다음" })).toBeEnabled();
    expect(replace).not.toHaveBeenCalled();
  });
});
