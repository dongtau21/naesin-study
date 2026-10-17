import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Button } from "@/components/Button";

describe("Button", () => {
  it("renders a primary button with its label", () => {
    render(<Button variant="primary">시작하기</Button>);
    expect(screen.getByRole("button", { name: "시작하기" })).toBeEnabled();
  });

  it("is disabled and marked busy while busy", () => {
    render(<Button variant="primary" busy>시작하기</Button>);
    const button = screen.getByRole("button", { name: "시작하기" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
  });

  it("does not fire onClick while busy", async () => {
    const onClick = vi.fn();
    render(<Button variant="ghost" busy onClick={onClick}>다음</Button>);
    await userEvent.click(screen.getByRole("button", { name: "다음" }));
    expect(onClick).not.toHaveBeenCalled();
  });
});
