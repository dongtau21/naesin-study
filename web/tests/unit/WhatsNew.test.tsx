import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { WhatsNew } from "@/components/WhatsNew";
import { OPEN_EVENT, RELEASES, SEEN_KEY } from "@/lib/whatsNew";

describe("WhatsNew (업데이트 창 B)", () => {
  it("opens with a chip for every item, jumps by chip, counts n/N, and skip remembers it was seen", () => {
    const latest = RELEASES[0];
    const n = latest.items.length;
    expect(n).toBeGreaterThanOrEqual(3);
    render(<WhatsNew />);
    act(() => void window.dispatchEvent(new Event(OPEN_EVENT)));
    const chips = screen.getAllByRole("tab");
    expect(chips).toHaveLength(n);
    expect(screen.getByRole("button", { name: `다음 (1/${n})` })).toBeInTheDocument();
    fireEvent.click(chips[1]);
    expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent(latest.items[1].title);
    expect(screen.getByRole("button", { name: `다음 (2/${n})` })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "건너뛰기" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(localStorage.getItem(SEEN_KEY)).toBe(latest.id);
  });

  it("does not pop up by itself unless the release is announced", () => {
    expect(RELEASES[0].announce).toBeFalsy();
  });
});
