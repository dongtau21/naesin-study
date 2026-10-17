import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LoadingDots } from "@/components/LoadingDots";

describe("LoadingDots", () => {
  it("announces loading with three dots", () => {
    render(<LoadingDots />);
    const status = screen.getByRole("status", { name: "불러오는 중" });
    expect(status.children).toHaveLength(3);
  });
});
