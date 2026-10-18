import { describe, expect, it, vi } from "vitest";
vi.mock("@/lib/server/aiKey", () => ({ loadMyKey: async () => null }));
import { leaksAnswer } from "@/lib/server/lessonTeacher";

describe("hints never hand over the answer", () => {
  it("catches the answer word or number", () => {
    const q = { type: "choice" as const, answer: 2, choices: ["since", "for", "during", "ago"] };
    expect(leaksAnswer("정답은 during이야!", q)).toBe(true);
    expect(leaksAnswer("답은 3번이야", q)).toBe(true);
    expect(leaksAnswer("기간을 나타내는 말을 떠올려 봐", q)).toBe(false);
    expect(leaksAnswer("정답은 O야", { type: "ox" as const, answer: true, choices: [] })).toBe(true);
  });
});
