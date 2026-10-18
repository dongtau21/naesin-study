import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn(), back: vi.fn(), refresh: vi.fn() }) }));

const examUpsertSingle = vi.fn();
const subjectsDelete = vi.fn();
const subjectsInsertSelect = vi.fn();
vi.mock("@/lib/server/session", async (orig) => ({
  ...(await orig<typeof import("@/lib/server/session")>()),
  apiUser: async () => ({
    userId: "u1",
    supabase: {
      from: (table: string) =>
        table === "exams"
          ? { upsert: () => ({ select: () => ({ single: examUpsertSingle }) }) }
          : { delete: () => ({ eq: () => ({ not: subjectsDelete }) }), upsert: () => ({ select: subjectsInsertSelect }) },
    },
  }),
}));

import { POST } from "@/app/api/setup/exam/route";
import { ExamScreen } from "@/app/(app)/setup/exam/ExamScreen";
import { TopBar } from "@/components/TopBar";

const today = new Date().toISOString().slice(0, 10);
const future = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
const past = new Date(Date.now() - 3 * 86_400_000).toISOString().slice(0, 10);

const req = (body: unknown) =>
  new Request("https://x/api/setup/exam", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });

beforeEach(() => {
  [push, examUpsertSingle, subjectsDelete, subjectsInsertSelect].forEach((f) => f.mockReset());
  examUpsertSingle.mockResolvedValue({ data: { id: "e1" }, error: null });
  subjectsDelete.mockResolvedValue({ error: null });
  subjectsInsertSelect.mockResolvedValue({ data: [{}, {}], error: null });
});
afterEach(() => vi.unstubAllGlobals());

describe("POST /api/setup/exam", () => {
  const good = { name: "2학기 기말고사", date: future, subjects: [{ subject: "english", range: "3과~5과" }, { subject: "science" }] };

  it("saves the exam and replaces its subjects", async () => {
    expect(await (await POST(req(good))).json()).toEqual({ ok: true });
  });

  it.each([
    ["unknown name", { ...good, name: "모의고사" }],
    ["past date", { ...good, date: past }],
    ["no subjects", { ...good, subjects: [] }],
    ["unknown subject", { ...good, subjects: [{ subject: "math" }] }],
    ["duplicate subject", { ...good, subjects: [{ subject: "english" }, { subject: "english" }] }],
    ["long range", { ...good, subjects: [{ subject: "english", range: "가".repeat(501) }] }],
  ])("rejects %s", async (_label, body) => {
    expect((await POST(req(body))).status).toBe(400);
  });
});

describe("ExamScreen", () => {
  it("needs a name and a future date before moving on", async () => {
    render(<ExamScreen today={today} />);
    const next = screen.getByRole("button", { name: "다음" });
    expect(next).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "2학기 기말고사" }));
    expect(next).toBeDisabled();
    const date = screen.getByLabelText("시험 첫날");
    expect(date).toHaveAttribute("min", today);
    await userEvent.type(date, future);
    expect(next).toBeEnabled();
    expect(screen.getByText(/^D-\d+$/)).toBeInTheDocument();
  });

  it("asks for subjects, then saves and finishes", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true })));
    vi.stubGlobal("fetch", fetchMock);
    render(<ExamScreen today={today} />);
    await userEvent.click(screen.getByRole("button", { name: "2학기 기말고사" }));
    await userEvent.type(screen.getByLabelText("시험 첫날"), future);
    await userEvent.click(screen.getByRole("button", { name: "다음" }));
    const save = screen.getByRole("button", { name: "다 골랐어요" });
    expect(save).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "영어" }));
    await userEvent.type(screen.getByLabelText("영어 범위"), "3과~5과");
    await userEvent.click(save);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      name: "2학기 기말고사",
      date: future,
      subjects: [{ subject: "english", range: "3과~5과" }],
    });
    expect(push).toHaveBeenCalledWith("/setup/done");
  });
});

describe("TopBar with an exam", () => {
  it("shows the exam and its D-day under the school", () => {
    render(<TopBar school="경성고" grade={2} exam={{ name: "2학기 기말고사", dday: 18 }} />);
    expect(screen.getByText("경성고 2학년")).toBeInTheDocument();
    expect(screen.getByText("기말고사")).toBeInTheDocument();
    expect(screen.getByText("D-18")).toBeInTheDocument();
  });

  it("says D-day on the day", () => {
    render(<TopBar school="경성고" grade={2} exam={{ name: "2학기 기말고사", dday: 0 }} />);
    expect(screen.getByText("D-day")).toBeInTheDocument();
  });
});
