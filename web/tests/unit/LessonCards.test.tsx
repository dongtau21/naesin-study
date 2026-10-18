import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn(), refresh: vi.fn() }) }));

import { LessonScreen } from "@/app/(app)/lesson/[id]/LessonScreen";
import type { LessonQuestion } from "@/lib/lesson";
import type { Stone } from "@/lib/planner";

const stone: Stone = { id: "s1", stage: "understand", subject: "science", title: "과학 · 이해하기", concept_ids: ["c1"], question_ids: ["q1", "q2"], status: "todo" };
const questions: LessonQuestion[] = [
  { id: "q1", concept_id: "c1", type: "ox", prompt: "광합성은 엽록체에서 일어난다.", choices: [], answer: true, explanation: "엽록체", evidence: "82쪽", difficulty: 1 },
  { id: "q2", concept_id: "c1", type: "choice", prompt: "광합성의 산물은?", choices: ["포도당", "단백질", "지방"], answer: 0, explanation: "포도당", evidence: "82쪽", difficulty: 1 },
];
const cards = [{ concept_id: "c1", name: "광합성", core: "빛으로 포도당을 만든다.", quote: "광합성은…", example: "태양광 공장", remember: ["엽록체", "포도당"] }];

describe("이해하기 돌: 미리 찍어보기 → 개념 카드 → 확인 → 내 말로", () => {
  it("runs through the whole order without crashing", () => {
    render(<LessonScreen stone={stone} questions={questions} cards={cards} preview={{}} />);
    // guess first
    expect(screen.getByText("먼저 찍어보기")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "O" }));
    fireEvent.click(screen.getByRole("button", { name: "확인" }));
    fireEvent.click(screen.getByRole("button", { name: "개념 배우러 가기" }));
    // the card
    expect(screen.getByText("빛으로 포도당을 만든다.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "이해했어요, 확인해 볼게요" }));
    // the same OX, now scored
    fireEvent.click(screen.getByRole("radio", { name: "O" }));
    fireEvent.click(screen.getByRole("button", { name: "확인" }));
    fireEvent.click(screen.getByRole("button", { name: "계속" }));
    fireEvent.click(screen.getByRole("radio", { name: /포도당/ }));
    fireEvent.click(screen.getByRole("button", { name: "확인" }));
    fireEvent.click(screen.getByRole("button", { name: "계속" }));
    // say it in my own words
    expect(screen.getByText(/친구한테 설명하듯/)).toBeInTheDocument();
  });
});
