import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), back: vi.fn() }), usePathname: () => "/teacher" }));
vi.mock("@/lib/uploadClient", () => ({ uploadMaterial: vi.fn() }));

import { TeacherChat } from "@/app/(app)/teacher/TeacherChat";

Element.prototype.scrollIntoView = vi.fn();
afterEach(() => vi.unstubAllGlobals());

const packs = [{ id: "korean_history-2-4", title: "Ⅱ-4 4·19 혁명과 5·16 군사 정변", subject: "korean_history" }];
const photo = () => new File([new Uint8Array([1, 2, 3])], "a.jpg", { type: "image/jpeg" });

describe("AI 탭 사진 보낼 때", () => {
  it("shows the four choices and where questions go, even when the AI can't tell the unit", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: false }))));
    vi.stubGlobal("createImageBitmap", vi.fn().mockRejectedValue(new Error("no")));
    const { container } = render(<TeacherChat history={[]} subjects={["korean_history"]} hasKey packs={packs} />);
    fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [photo()] } });
    expect(await screen.findByText("이 사진으로 뭐 할까요?")).toBeInTheDocument();
    for (const name of ["단원 골라서 넣기", "이 문제 풀어 줘", "벼락치기로 외우기", "그냥 보내기"]) expect(screen.getByRole("button", { name: new RegExp(name) })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText(/AI가 보기엔/)).toBeNull());
    expect(screen.getByRole("radio", { name: "실전 3" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /단원 골라서 넣기/ }));
    expect(screen.getByRole("button", { name: /4·19 혁명과 5·16/ })).toBeInTheDocument();
  });

  it("hides the 'changed today' strip and undo before SQL 0025", () => {
    render(<TeacherChat history={[{ id: 1, role: "buddy", body: "바꿨어", material_id: null, created_at: "", links: [{ label: "범위에서 뺌: 2-3", href: "/", kind: "hide", id: 9 }] }]} subjects={["korean_history"]} hasKey todayChanges={null} />);
    expect(screen.getByText("범위에서 뺌: 2-3")).toBeInTheDocument();
    expect(screen.queryByText(/오늘 AI가 바꾼 것/)).toBeNull();
    expect(screen.queryByRole("button", { name: "되돌리기" })).toBeNull();
  });
});
