import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), back: vi.fn() }) }));

import { PlanSheet } from "@/app/(app)/DailyPlan";
import { queues, type PlanPrefs } from "@/lib/plan";
import type { PackSummary } from "@/lib/server/packs";

const pack = (id: string, subject: PackSummary["subject"], n: number): PackSummary => ({
  id,
  subject,
  book: "",
  title: id,
  order: 0,
  pages: "",
  lines: 0,
  questions: 0,
  stages: Array.from({ length: n }, (_, k) => ({ name: `돌 ${k}`, key: `k${k}`, from: k, to: k })),
});
const packs = [pack("e", "english", 54), pack("h", "korean_history", 110), pack("s", "science", 10)];
const show = (plan: PlanPrefs) =>
  render(<PlanSheet plan={plan} packs={packs} q={queues(packs, () => false)} total={174} examDate="2026-12-14" today="2026-10-21" onClose={() => {}} onSaved={() => {}} />);
const slider = (name: string) => screen.getByRole("slider", { name: `${name} 하루 돌 수` });

describe("PlanSheet", () => {
  it("shows one slider per subject with packs, 사회 as 준비 중, and the totals", () => {
    show({ per: { english: 3, korean_history: 4, science: 2 } });
    expect(slider("영어")).toHaveValue("3");
    expect(screen.getByText("3돌")).toBeInTheDocument();
    expect(screen.getByText("준비 중 · 팩이 생기면 열려요")).toBeInTheDocument();
    expect(screen.getByText("하루 총 9돌 · 약 1시간 48분")).toBeInTheDocument();
    expect(screen.getByText(/전체 1회독 끝 11\/17/)).toBeInTheDocument();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("warns when a subject ends after the teacher's line and fixes it with one button", () => {
    show({ per: { english: 3, korean_history: 4, science: 2 } });
    fireEvent.change(slider("한국사"), { target: { value: "2" } });
    expect(screen.getByText("한국사가 늦어요 (12/14 끝)")).toBeInTheDocument();
    expect(screen.getByText("하루 3돌이면 11/26에 끝나요")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "3돌로 맞추기" }));
    expect(slider("한국사")).toHaveValue("3");
    expect(screen.queryByText(/늦어요/)).toBeNull();
  });

  it("a subject at 0 rests: no warning, no end date, no NaN", () => {
    show({ per: { english: 3, korean_history: 4, science: 2 } });
    fireEvent.change(slider("과학"), { target: { value: "0" } });
    expect(screen.getByText("쉬는 중")).toBeInTheDocument();
    expect(screen.getByText("쉬는 과목이 있어서 1회독이 안 끝나요")).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/NaN|Infinity/);
  });
});
