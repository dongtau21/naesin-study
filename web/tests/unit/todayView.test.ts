import { describe, expect, it } from "vitest";
import type { Stone } from "@/lib/planner";
import { currentStone, homeState, pathOffset, planMinutes, sections } from "@/lib/todayView";

const stone = (id: string, subject: Stone["subject"], status: Stone["status"] = "todo"): Stone => ({
  id,
  stage: "understand",
  subject,
  title: id,
  concept_ids: [],
  question_ids: [],
  status,
});

const stats = (ready: number, toGenerate: number) => ({ concepts: ready + toGenerate, ready, toGenerate, minutesNeeded: 15, examDate: "2026-12-01" });

describe("homeState", () => {
  const base = { hasExam: true, material: { kind: "ready" as const }, plan: null, stats: stats(0, 0) };

  it("asks for an exam first, then materials", () => {
    expect(homeState({ ...base, hasExam: false }).kind).toBe("noexam");
    expect(homeState({ ...base, material: { kind: "none" } }).kind).toBe("nomaterials");
  });

  it("shows today's path once there is a plan, even while another material is still being read", () => {
    const plan = { condition: 2, stones: [stone("a", "english")] };
    expect(homeState({ ...base, plan, material: { kind: "reading", id: "m", title: "t", progress: 1, total: 4 } }).kind).toBe("path");
  });

  it("without a plan: reading first, then plan if questions exist, then make questions, then explain", () => {
    expect(homeState({ ...base, material: { kind: "reading", id: "m", title: "t", progress: 1, total: 4 } }).kind).toBe("reading");
    expect(homeState({ ...base, stats: stats(3, 10) }).kind).toBe("plan");
    expect(homeState({ ...base, stats: stats(3, 10), wantsCheck: true }).kind).toBe("placement");
    expect(homeState({ ...base, stats: stats(0, 10) })).toEqual({ kind: "prepare", left: 10 });
    expect(homeState(base).kind).toBe("noconcepts");
  });

  it("an empty saved plan (nothing to study) falls through to the next step", () => {
    expect(homeState({ ...base, plan: { condition: 2, stones: [] }, stats: stats(0, 4) }).kind).toBe("prepare");
  });
});

describe("path helpers", () => {
  it("finds the first unfinished stone, or -1 when all are done", () => {
    expect(currentStone([stone("a", "english", "done"), stone("b", "english"), stone("c", "science")])).toBe(1);
    expect(currentStone([stone("a", "english", "done")])).toBe(-1);
  });

  it("groups consecutive stones of one subject under one banner, keeping their path position", () => {
    const s = sections([stone("a", "english"), stone("b", "english"), stone("c", "science"), stone("d", "english")]);
    expect(s.map((x) => [x.subject, x.stones.map((y) => `${y.index}${y.stone.id}`)])).toEqual([
      ["english", ["0a", "1b"]],
      ["science", ["2c"]],
      ["english", ["3d"]],
    ]);
  });

  it("winds the path left and right like a river", () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8].map(pathOffset)).toEqual([0, 44, 66, 44, 0, -44, -66, -44, 0]);
  });

  it("counts five minutes a stone", () => {
    expect(planMinutes([stone("a", "english"), stone("b", "english")])).toBe(10);
  });
});
