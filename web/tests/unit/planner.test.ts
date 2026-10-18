import { describe, expect, it } from "vitest";
import { CONDITION_MINUTES, minutesNeededPerDay, newConceptsPerDay, planToday, type PlanInput } from "@/lib/planner";

const q = (id: string, type: string, difficulty = 1) => ({ id, type, difficulty });
function bank(conceptId: string) {
  // what generation makes per concept: 2 OX, 2 easy choice, 2 blanks, 1 hard choice, 1 essay
  return [
    q(`${conceptId}-o1`, "ox"),
    q(`${conceptId}-o2`, "ox"),
    q(`${conceptId}-c1`, "choice"),
    q(`${conceptId}-b1`, "blank"),
    q(`${conceptId}-b2`, "blank"),
    q(`${conceptId}-c2`, "choice"),
    q(`${conceptId}-c3`, "choice", 3),
    q(`${conceptId}-e1`, "essay", 3),
  ];
}
function input(over: Partial<PlanInput> = {}): PlanInput {
  const concepts = Array.from({ length: 12 }, (_, i) => ({
    id: `c${i + 1}`,
    subject: i < 8 ? ("english" as const) : ("science" as const),
    order: i + 1,
    state: "new" as const,
  }));
  return {
    today: "2026-10-18",
    examDate: "2026-12-04",
    condition: 2,
    concepts,
    questions: Object.fromEntries(concepts.map((c) => [c.id, bank(c.id)])),
    ...over,
  };
}

describe("condition", () => {
  it("maps the lever to minutes", () => {
    expect(CONDITION_MINUTES).toEqual([15, 20, 30, 45, 60]);
  });
});

describe("newConceptsPerDay", () => {
  it("spreads new concepts so the range is done two weeks before the exam", () => {
    // finish by 11-20 → 34 study days from 10-18 inclusive
    expect(newConceptsPerDay(68, "2026-10-18", "2026-12-04")).toBe(2);
    expect(newConceptsPerDay(0, "2026-10-18", "2026-12-04")).toBe(0);
  });
  it("crams what's left once inside the last two weeks", () => {
    expect(newConceptsPerDay(10, "2026-11-30", "2026-12-04")).toBe(3);
  });
});

describe("planToday", () => {
  it("fits the condition: about one 5-minute stone per 5 minutes", () => {
    for (const [condition, max] of [[0, 3], [2, 6], [4, 12]] as const) {
      const stones = planToday(input({ condition }));
      expect(stones.length).toBeGreaterThan(0);
      expect(stones.length).toBeLessThanOrEqual(max);
    }
  });

  it("orders each concept group as understand → fill → practice", () => {
    const stages = planToday(input({ condition: 4 })).map((s) => s.stage);
    expect(stages.indexOf("understand")).toBeLessThan(stages.indexOf("fill"));
    expect(stages.indexOf("fill")).toBeLessThan(stages.indexOf("practice"));
  });

  it("puts 5–8 verified questions in every stone and never repeats one", () => {
    const stones = planToday(input({ condition: 4, examDate: "2026-10-25" }));
    const ids = stones.flatMap((s) => s.question_ids);
    expect(new Set(ids).size).toBe(ids.length);
    for (const s of stones) {
      expect(s.question_ids.length).toBeGreaterThanOrEqual(5);
      expect(s.question_ids.length).toBeLessThanOrEqual(8);
    }
  });

  it("skips concepts already known and starts with the earliest pages", () => {
    const base = input();
    const concepts = base.concepts.map((c) => (c.id === "c1" ? { ...c, state: "known" as const } : c));
    const stones = planToday({ ...base, concepts });
    const first = stones.find((s) => s.stage === "understand")!;
    expect(first.concept_ids).not.toContain("c1");
    expect(first.concept_ids).toContain("c2");
  });

  it("gives an empty plan when no questions exist yet", () => {
    expect(planToday(input({ questions: {} }))).toEqual([]);
  });

  it("titles stones in plain Korean with the subject", () => {
    const s = planToday(input())[0];
    expect(s.title).toMatch(/^(영어|과학) · /);
    expect(s.status).toBe("todo");
    expect(s.id).toBe("2026-10-18-1");
  });
});

describe("planToday with the 내 상태 survey", () => {
  it("skips the introduction for a subject you're good at, and goes straight to practice when confident", () => {
    const good = planToday(input({ levels: { english: { level: 3, target: null } } }));
    expect(good.filter((s) => s.subject === "english").some((s) => s.stage === "understand")).toBe(false);
    expect(good.some((s) => s.subject === "english" && s.stage === "fill")).toBe(true);
    const sure = planToday(input({ levels: { english: { level: 4, target: null } } }));
    expect(new Set(sure.filter((s) => s.subject === "english").map((s) => s.stage))).toEqual(new Set(["practice"]));
    // other subjects keep the full order
    expect(sure.some((s) => s.subject === "science" && s.stage === "understand")).toBe(true);
  });

  it("puts the hardest practice questions first when aiming for 1–2등급", () => {
    const plan = planToday(input({ condition: 4, levels: { english: { level: 2, target: 1 } } }));
    const practice = plan.find((s) => s.subject === "english" && s.stage === "practice")!;
    expect(practice.question_ids[0]).toMatch(/-(c3|e1)$/);
  });
});

describe("minutesNeededPerDay", () => {
  it("turns the pace into minutes (2 concepts ≈ 3 five-minute stones)", () => {
    expect(minutesNeededPerDay(68, "2026-10-18", "2026-12-04")).toBe(15);
    expect(minutesNeededPerDay(10, "2026-11-30", "2026-12-04")).toBe(30);
    expect(minutesNeededPerDay(0, "2026-10-18", "2026-12-04")).toBe(0);
  });
});

describe("warm-up and auto difficulty", () => {
  it("opens the day with a review of due cards (one subject, no essays, counts as a stone)", () => {
    const stones = planToday(input({ warmup: ["c1", "c2", "c9"] }));
    expect(stones[0]).toMatchObject({ stage: "warmup", subject: "english", status: "todo" });
    expect(stones[0].concept_ids).toEqual(["c1", "c2"]);
    expect(stones[0].question_ids).toHaveLength(5);
    expect(stones[0].question_ids.some((id) => id.includes("-e"))).toBe(false);
    expect(stones.length).toBeLessThanOrEqual(6);
    // warm-up questions aren't reused later today
    const later = stones.slice(1).flatMap((s) => s.question_ids);
    expect(later.some((id) => stones[0].question_ids.includes(id))).toBe(false);
  });

  it("no warm-up on the shortest day or without due cards", () => {
    expect(planToday(input({ condition: 0, warmup: ["c1"] }))[0].stage).not.toBe("warmup");
    expect(planToday(input({ warmup: [] }))[0].stage).not.toBe("warmup");
  });

  it("90%+ this week skips the introduction; 60% or less starts from it, one concept at a time", () => {
    const harder = planToday(input({ recent: { english: { accuracy: 95, answered: 20 } } }));
    expect(harder.filter((s) => s.subject === "english").some((s) => s.stage === "understand")).toBe(false);
    const easier = planToday(input({ levels: { english: { level: 3, target: null } }, recent: { english: { accuracy: 50, answered: 20 } } }));
    const first = easier.find((s) => s.subject === "english")!;
    expect(first.stage).toBe("understand");
    expect(first.concept_ids).toHaveLength(1);
  });

  it("too few answers this week changes nothing", () => {
    expect(planToday(input({ recent: { english: { accuracy: 100, answered: 4 } } }))).toEqual(planToday(input()));
  });
});

describe("쌤 강조", () => {
  it("marked concepts come before the rest of the new ones", () => {
    const stones = planToday(input({ emphasis: ["c7"] }));
    expect(stones[0].concept_ids).toContain("c7");
  });
});
