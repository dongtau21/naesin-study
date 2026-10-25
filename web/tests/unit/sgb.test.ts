import { describe, expect, it } from "vitest";
import { hexPoints, parseSgb, SGB_AXES, SGB_CRIT } from "@/lib/sgb";

describe("생기부 리포트 모양 다듬기 (parseSgb)", () => {
  it("모자란 축·기준은 0점으로, 넘는 점수는 잘라서", () => {
    const r = parseSgb({ type: { title: "탐구열정", word: "다재다능형" }, radar: [{ name: "성적", score: 140 }], crit: [{ name: "학업역량", score: 82, note: "좋아요" }], ai: 1200, summary: "요약", tags: ["#성실"] })!;
    expect(r.radar.map((x) => x.name)).toEqual([...SGB_AXES]);
    expect(r.radar[0].score).toBe(100);
    expect(r.radar[1].score).toBe(0);
    expect(r.crit.map((x) => x.name)).toEqual([...SGB_CRIT]);
    expect(r.crit[1]).toEqual({ name: "학업역량", score: 82, note: "좋아요" });
    expect(r.ai).toBe(1000);
    expect(r.tags).toEqual(["성실"]);
  });
  it("쓸 게 없으면 null", () => {
    expect(parseSgb({})).toBeNull();
    expect(parseSgb("x")).toBeNull();
  });
  it("육각형 꼭짓점: 100점은 위로 반지름만큼", () => {
    expect(hexPoints([100, 0, 0, 0, 0, 0], 110, 100, 70).split(" ")[0]).toBe("110,30");
  });
});
