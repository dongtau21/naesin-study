import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { forgetTopBar, RememberedTopBar, resetTopBarMemory } from "@/components/RememberedTopBar";
import { schoolLine } from "@/components/TopBar";

const info = { school: "경성고등학교", grade: 1, exam: { name: "2학기 기말고사", exam_date: "2099-12-01" } };

describe("RememberedTopBar", () => {
  beforeEach(() => {
    localStorage.clear();
    resetTopBarMemory();
  });
  afterEach(cleanup);

  it("shows the server's line and remembers it for the next visit", () => {
    render(<RememberedTopBar info={info} />);
    expect(screen.getByText("경성고 1학년")).toBeInTheDocument();
    cleanup();
    resetTopBarMemory();
    render(<RememberedTopBar />);
    expect(screen.getByText("경성고 1학년")).toBeInTheDocument();
    expect(screen.getByText("기말고사")).toBeInTheDocument();
  });

  it("shows nothing remembered after logout", () => {
    render(<RememberedTopBar info={info} />);
    cleanup();
    forgetTopBar();
    render(<RememberedTopBar />);
    expect(screen.queryByText("경성고 1학년")).toBeNull();
    expect(screen.getByRole("link", { name: "설정" })).toBeInTheDocument();
  });
});

describe("schoolLine", () => {
  it("shortens 고등학교 to 고, however it was typed", () => {
    expect(schoolLine("경성고등학교", 1)).toBe("경성고 1학년");
    expect(schoolLine("경성 고등학교", 2)).toBe("경성고 2학년");
    expect(schoolLine("경성고", 3)).toBe("경성고 3학년");
    expect(schoolLine(null, 3)).toBe("");
  });
});
