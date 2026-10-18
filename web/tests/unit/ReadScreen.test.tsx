import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace, push: vi.fn(), back: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/lib/supabase/client", () => ({ createBrowserSupabase: () => ({ storage: { from: () => ({ upload: vi.fn() }) } }) }));

import { ReadScreen } from "@/app/(app)/materials/[id]/ReadScreen";

const base = { id: "m1", owner_id: "u1", kind: "notes", subject: "science", title: "오늘 필기", mime: "image/jpeg", file_count: 8, mine: true };
const detail = (over: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
  ok: true,
  material: { ...base, status: "ready", progress: 0, total: 8, ...over },
  concepts: [],
  issues: [],
  trend: null,
  ...extra,
});

function routes(seq: Record<string, unknown[]>) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const key = `${init?.method ?? "GET"} ${url}`;
    const next = seq[key]?.shift();
    if (!next) throw new Error(`unexpected ${key}`);
    return new Response(JSON.stringify(next));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => replace.mockReset());
afterEach(() => vi.unstubAllGlobals());

describe("ReadScreen", () => {
  it("keeps reading chunk by chunk, then shows what AI found", async () => {
    routes({
      "GET /api/materials/m1": [
        detail({}),
        detail({ progress: 4 }),
        detail(
          { status: "done", progress: 8 },
          { concepts: [{ name: "광합성", summary: "빛에너지를…", evidence: "사진 1", page: null, photo: 1 }, { name: "엽록체", summary: "…", evidence: "사진 3", page: null, photo: 3 }] },
        ),
      ],
      "POST /api/materials/m1/read": [
        { ok: true, status: "reading", progress: 4, total: 8, issues: [] },
        { ok: true, status: "done", progress: 8, total: 8, issues: [] },
      ],
    });
    render(<ReadScreen id="m1" />);
    expect(await screen.findByText("개념 2개를 찾았어요")).toBeInTheDocument();
    expect(screen.getByText("광합성")).toBeInTheDocument();
    expect(screen.getByText("사진 1")).toBeInTheDocument();
  });

  it("asks once what was hard after notes, and saves the answer", async () => {
    const fetchMock = routes({
      "GET /api/materials/m1": [detail({ status: "done", progress: 8 })],
      "POST /api/class-notes": [{ ok: true }],
    });
    render(<ReadScreen id="m1" />);
    await userEvent.type(await screen.findByLabelText("오늘 수업에서 어려웠던 거 있어요?"), "광합성 명반응");
    await userEvent.click(screen.getByRole("button", { name: "저장하기" }));
    const call = fetchMock.mock.calls.find((c) => c[0] === "/api/class-notes")!;
    expect(JSON.parse(String(call[1]!.body))).toEqual({ answer: "광합성 명반응", materialId: "m1" });
    expect(await screen.findByText("저장했어요. 오늘 길에 반영할게요.")).toBeInTheDocument();
  });

  it("lists blurry photos to retake", async () => {
    routes({
      "GET /api/materials/m1": [detail({ status: "done", progress: 8 }, { issues: [{ item: 3, reason: "흐려요" }] })],
    });
    render(<ReadScreen id="m1" />);
    expect(await screen.findByText("3번째 사진이 흐려요. 그 장만 다시 찍어 주세요.")).toBeInTheDocument();
    expect(screen.getByLabelText("3번째 사진 다시 찍기")).toBeInTheDocument();
  });

  it("stops with a clear message when the AI quota is used up", async () => {
    routes({
      "GET /api/materials/m1": [detail({})],
      "POST /api/materials/m1/read": [{ ok: false, reason: "quota" }],
    });
    render(<ReadScreen id="m1" />);
    expect(await screen.findByText("오늘 무료 AI 한도를 다 썼어요. 오후 4~5시쯤 다시 채워져요.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "다시 시도" })).toBeInTheDocument();
  });

  it("shows a friend's shared material without reading or deleting it", async () => {
    routes({ "GET /api/materials/m1": [detail({ status: "done", kind: "textbook", mime: "application/pdf", mine: false })] });
    render(<ReadScreen id="m1" />);
    expect(await screen.findByText("친구가 올린 자료예요")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "이 자료 지우기" })).toBeNull();
  });
});
