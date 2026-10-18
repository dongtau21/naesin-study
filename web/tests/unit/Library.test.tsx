import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn() }) }));

import { LibraryList } from "@/app/(app)/materials/LibraryList";
import { homeMaterialState } from "@/lib/materials";

const row = (over: Record<string, unknown>) => ({
  id: "m",
  kind: "notes",
  title: "필기",
  status: "done",
  progress: 4,
  total: 4,
  created_at: "2026-10-18T10:00:00Z",
  mine: true,
  ...over,
});

describe("LibraryList", () => {
  it("splits mine from my group's and shows reading progress", () => {
    render(
      <LibraryList
        rows={[
          row({ id: "a", title: "과학 10/18 필기", status: "reading", progress: 2, total: 4 }),
          row({ id: "b", kind: "textbook", title: "영어 교과서", mine: false }),
        ] as never}
      />,
    );
    expect(screen.getByRole("heading", { name: "내 자료" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "친구들이 올린 자료" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /과학 10\/18 필기/ })).toHaveAttribute("href", "/materials/a");
    expect(screen.getByText("읽는 중 2/4")).toBeInTheDocument();
    expect(screen.getByText("읽음")).toBeInTheDocument();
  });

  it("invites the first upload when empty", () => {
    render(<LibraryList rows={[]} />);
    expect(screen.getByRole("heading", { name: "아직 올린 자료가 없어요" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "자료 올리기" })).toHaveAttribute("href", "/materials/new");
  });
});

describe("homeMaterialState", () => {
  it("prefers an unfinished reading of mine, then 'none', then 'ready'", () => {
    expect(homeMaterialState([])).toEqual({ kind: "none" });
    expect(homeMaterialState([row({ status: "done" })] as never)).toEqual({ kind: "ready" });
    expect(homeMaterialState([row({ status: "done" }), row({ id: "r", status: "reading", progress: 1, total: 3 })] as never)).toEqual({
      kind: "reading",
      id: "r",
      progress: 1,
      total: 3,
      title: "필기",
    });
    expect(homeMaterialState([row({ id: "f", status: "reading", mine: false })] as never)).toEqual({ kind: "ready" });
  });
});
