import { describe, expect, it } from "vitest";
import { CYCLE_LEN, cycleKind, cyclePacks, cycleRound, seeded } from "@/lib/cycle";
import { firstRound, queues } from "@/lib/plan";
import type { PackSummary } from "@/lib/server/packs";

const pack = (id: string, subject: PackSummary["subject"], n: number): PackSummary =>
  ({ id, subject, book: "", title: id, order: 1, pages: "", lines: 0, questions: 0, stages: Array.from({ length: n }, (_, k) => ({ name: `돌 ${k}`, key: `k${k}`, from: k, to: k })) }) as unknown as PackSummary;

describe("범위 끝 뒤 복습 사이클", () => {
  const base = [pack("science-01", "science", 2), pack("english-l3-1", "english", 1)];
  const all = [...base, ...cyclePacks(base)];

  it("과목 범위를 다 끝내기 전엔 사이클 돌이 안 나옴", () => {
    const q = queues(all, () => false);
    expect(q.science!.some((s) => s.cycle)).toBe(false);
    expect(q.science!.length).toBe(2);
  });
  it("과목 범위를 다 끝내면 그 과목만 사이클 돌이 줄을 섬 (오답 총정리부터)", () => {
    const q = queues(all, (id) => id === "science-01");
    expect(q.science!.length).toBe(CYCLE_LEN);
    expect(q.science![0].cycle).toBe("wrongs");
    expect(q.science![0].packId).toBe("rc-science-1");
    expect(q.english!.every((s) => !s.cycle)).toBe(true);
    // 1회독 남은 돌 셈엔 안 들어감
    expect(firstRound(q).science!.length).toBe(0);
  });
  it("다섯 가지가 차례로 돌고 바퀴 수가 늘어남", () => {
    expect([1, 2, 3, 4, 5, 6].map(cycleKind)).toEqual(["wrongs", "blank", "hard", "mock", "essence", "wrongs"]);
    expect(cycleRound(5)).toBe(1);
    expect(cycleRound(6)).toBe(2);
  });
  it("섞기는 씨앗이 같으면 같고 다르면 다름", () => {
    const list = Array.from({ length: 20 }, (_, i) => i);
    expect(seeded(list, "a")).toEqual(seeded(list, "a"));
    expect(seeded(list, "a")).not.toEqual(seeded(list, "b"));
    expect([...seeded(list, "a")].sort((x, y) => x - y)).toEqual(list);
  });
});
