import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn(), back: vi.fn(), refresh: vi.fn() }) }));

import { ScheduleScreen } from "@/app/(app)/setup/schedule/ScheduleScreen";

const slots = [
  { day: "mon", start: "08:00", end: "16:30", kind: "school", label: "학교" },
  { day: "mon", start: "18:00", end: "22:00", kind: "academy", label: "영어학원" },
  { day: "tue", start: "19:00", end: "22:00", kind: "academy", label: "과학학원" },
];

function respondSequence(...bodies: unknown[]) {
  const fetchMock = vi.fn();
  bodies.forEach((b) => fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(b))));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => push.mockReset());
afterEach(() => vi.unstubAllGlobals());

describe("ScheduleScreen", () => {
  it("keeps 정리하기 off until something is written", async () => {
    render(<ScheduleScreen />);
    expect(screen.getByRole("button", { name: "AI로 정리하기" })).toBeDisabled();
    await userEvent.type(screen.getByLabelText("하루 일과"), "학교 8시");
    expect(screen.getByRole("button", { name: "AI로 정리하기" })).toBeEnabled();
  });

  it("shows the organized week by day and saves it", async () => {
    const fetchMock = respondSequence({ ok: true, slots }, { ok: true });
    render(<ScheduleScreen />);
    await userEvent.type(screen.getByLabelText("하루 일과"), "학교 8시~4시 반");
    await userEvent.click(screen.getByRole("button", { name: "AI로 정리하기" }));
    expect(await screen.findByText("영어학원")).toBeInTheDocument();
    expect(screen.getByText("18:00 – 22:00")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: "화" }));
    expect(screen.getByText("과학학원")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "이대로 할게요" }));
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ raw: "학교 8시~4시 반", slots });
    expect(push).toHaveBeenCalledWith("/setup/exam");
  });

  it("lets you rewrite after seeing the result", async () => {
    respondSequence({ ok: true, slots });
    render(<ScheduleScreen />);
    await userEvent.type(screen.getByLabelText("하루 일과"), "학교");
    await userEvent.click(screen.getByRole("button", { name: "AI로 정리하기" }));
    await userEvent.click(await screen.findByRole("button", { name: "다시 적기" }));
    expect(screen.getByLabelText("하루 일과")).toHaveValue("학교");
  });

  it.each([
    ["empty", "요일과 시간을 넣어서 다시 적어 주세요."],
    ["quota", "오늘 무료 AI 한도를 다 썼어요. 오후 4~5시쯤 다시 채워져요."],
    ["nokey", "AI 열쇠부터 연결해 주세요."],
  ])("explains %s", async (reason, message) => {
    respondSequence({ ok: false, reason });
    render(<ScheduleScreen />);
    await userEvent.type(screen.getByLabelText("하루 일과"), "학교");
    await userEvent.click(screen.getByRole("button", { name: "AI로 정리하기" }));
    expect(await screen.findByText(message)).toBeInTheDocument();
  });
});
