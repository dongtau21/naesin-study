import { describe, expect, it } from "vitest";
import { parseTopic } from "@/lib/explore";

describe("탐구 주제 다듬기", () => {
  it("목차 번호 떼고, 모르는 방식은 빼고, 흔한 정도 모르면 보통", () => {
    const t = parseTopic({ title: "피보나치와 음계", toc: ["1. 동기", "2) 이론", "방법"], methods: ["실험", "춤추기"], common: "???" })!;
    expect(t.toc).toEqual(["동기", "이론", "방법"]);
    expect(t.methods).toEqual(["실험"]);
    expect(t.common).toBe("보통");
  });
  it("제목 없으면 버림", () => expect(parseTopic({ field: "자연" })).toBeNull());
});
