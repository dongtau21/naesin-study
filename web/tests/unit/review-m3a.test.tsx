import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const push = vi.fn();
const back = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, back, replace: vi.fn(), refresh: vi.fn() }) }));

import { ScheduleScreen } from "@/app/(app)/setup/schedule/ScheduleScreen";
import { ExamScreen } from "@/app/(app)/setup/exam/ExamScreen";
import { KeyScreen } from "@/app/(app)/setup/key/KeyScreen";
import { generateJson, MODEL_MAIN } from "@/lib/server/gemini";

beforeEach(() => [push, back].forEach((f) => f.mockReset()));
afterEach(() => vi.unstubAllGlobals());

const today = new Date().toISOString().slice(0, 10);
const future = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);

describe("schedule screen when the key can't be used", () => {
  it.each(["nokey", "invalid"])("offers a way back to the key step (%s)", async (reason) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: false, reason }))));
    render(<ScheduleScreen />);
    await userEvent.type(screen.getByLabelText("하루 일과"), "학교");
    await userEvent.click(screen.getByRole("button", { name: "AI로 정리하기" }));
    expect(await screen.findByRole("link", { name: "키 다시 연결하기" })).toHaveAttribute("href", "/setup/key");
  });
});

describe("exam screen back button", () => {
  it("goes from subjects back to the exam page and keeps the choices", async () => {
    render(<ExamScreen today={today} />);
    await userEvent.click(screen.getByRole("button", { name: "2학기 기말고사" }));
    await userEvent.type(screen.getByLabelText("시험 첫날"), future);
    await userEvent.click(screen.getByRole("button", { name: "다음" }));
    await userEvent.click(screen.getByRole("button", { name: "뒤로" }));
    expect(back).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "2학기 기말고사" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByLabelText("시험 첫날")).toHaveValue(future);
  });

  it("explains a past date (iOS ignores min)", async () => {
    render(<ExamScreen today={today} />);
    await userEvent.type(screen.getByLabelText("시험 첫날"), "2020-01-01");
    expect(screen.getByText("오늘 이후 날짜를 골라 주세요.")).toBeInTheDocument();
  });

  it("starts from the saved exam when changing it", () => {
    render(
      <ExamScreen
        today={today}
        initial={{ name: "2학기 기말고사", date: future, subjects: [{ subject: "english", range: "3과" }] }}
      />,
    );
    expect(screen.getByRole("button", { name: "2학기 기말고사" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByLabelText("시험 첫날")).toHaveValue(future);
  });
});

describe("key input", () => {
  it("masks without being a password field (no save-password prompt)", () => {
    render(<KeyScreen />);
    const input = screen.getByLabelText("API 키");
    expect(input).toHaveAttribute("type", "text");
    expect(input).toHaveAttribute("data-masked", "true");
  });
});

describe("gemini error handling", () => {
  const call = () => generateJson({ key: "k", model: MODEL_MAIN, system: "s", prompt: "p", schema: {} });

  it("calls a 400 a bad key only when Google says so", async () => {
    const invalid = { error: { details: [{ reason: "API_KEY_INVALID" }] } };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(invalid), { status: 400 })));
    expect(await call()).toEqual({ ok: false, reason: "invalid" });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { message: "schema" } }), { status: 400 })));
    expect(await call()).toEqual({ ok: false, reason: "failed" });
  });

  it("joins all text parts", async () => {
    const body = { candidates: [{ content: { parts: [{ text: '{"a":' }, { text: "1}" }] } }] };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(body))));
    expect(await call()).toEqual({ ok: true, data: { a: 1 } });
  });
});
