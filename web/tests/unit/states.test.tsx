import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";
import { LoadingState } from "@/components/states/LoadingState";
import { OfflineCover } from "@/components/states/OfflineCover";

afterEach(() => vi.useRealTimers());

describe("EmptyState", () => {
  it("shows title, body and a link action", () => {
    render(<EmptyState title="아직 카드가 없어요" body="공부를 시작하면 쌓여요." action={{ label: "시험 등록하기", href: "/setup" }} />);
    expect(screen.getByRole("heading", { name: "아직 카드가 없어요" })).toBeInTheDocument();
    expect(screen.getByText("공부를 시작하면 쌓여요.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "시험 등록하기" })).toHaveAttribute("href", "/setup");
  });

  it("renders a button action when given onClick", async () => {
    const onClick = vi.fn();
    render(<EmptyState title="없는 화면이에요" action={{ label: "홈으로", onClick }} />);
    await userEvent.click(screen.getByRole("button", { name: "홈으로" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe("ErrorState", () => {
  it("uses the default copy and retries once per tap", async () => {
    const onRetry = vi.fn();
    render(<ErrorState onRetry={onRetry} />);
    expect(screen.getByRole("heading", { name: "불러오지 못했어요" })).toBeInTheDocument();
    expect(screen.getByText("잠시 후 다시 시도해 주세요.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "다시 시도" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

describe("LoadingState", () => {
  it("stays invisible for the first 0.4 seconds", () => {
    vi.useFakeTimers();
    render(<LoadingState />);
    expect(screen.queryByRole("status")).toBeNull();
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(screen.getByRole("status", { name: "불러오는 중" })).toBeInTheDocument();
  });
});

describe("OfflineCover", () => {
  it("covers the screen after the connection has been gone for a while", () => {
    vi.useFakeTimers();
    Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
    render(<OfflineCover />);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    Object.defineProperty(navigator, "onLine", { value: false, configurable: true });
    act(() => {
      window.dispatchEvent(new Event("offline"));
      vi.advanceTimersByTime(1600);
    });
    expect(screen.getByRole("alertdialog")).toHaveTextContent("인터넷 연결해주세요");
    expect(screen.getByText("연결되면 하던 곳에서 이어서 할 수 있어요.")).toBeInTheDocument();
  });
});
