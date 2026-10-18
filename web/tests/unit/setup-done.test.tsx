import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace, push: vi.fn(), back: vi.fn(), refresh: vi.fn() }) }));

import { DoneScreen } from "@/app/(app)/setup/done/DoneScreen";
import { examSummary } from "@/lib/setup";

describe("DoneScreen", () => {
  it("congratulates and goes home", async () => {
    render(<DoneScreen />);
    expect(screen.getByRole("heading", { name: "준비 끝!" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "홈으로" }));
    expect(replace).toHaveBeenCalledWith("/");
  });
});

describe("examSummary", () => {
  it("turns a saved exam into name + D-day", () => {
    expect(examSummary({ name: "2학기 기말고사", exam_date: "2026-12-04" }, new Date("2026-11-16T12:00:00+09:00"))).toEqual({
      name: "2학기 기말고사",
      dday: 18,
    });
  });

  it("is null without an exam, and never negative after the exam", () => {
    expect(examSummary(null, new Date())).toBeNull();
    expect(examSummary({ name: "2학기 기말고사", exam_date: "2026-12-04" }, new Date("2026-12-10T12:00:00+09:00"))).toBeNull();
  });
});
