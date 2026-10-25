import { describe, expect, it } from "vitest";
import { okTurn, voiceOk } from "@/lib/server/teacher";

const ids = new Set(["kor-1", "eng-3"]);

describe("채팅 말투·id 검사 (공용 무료 AI 답을 쓸지)", () => {
  it("우사기는 괄호 밖에 외침만", () => {
    expect(voiceOk("usagi", "야하!! (영어부터 하자!) 우라!")).toBe(true);
    expect(voiceOk("usagi", "후웅 (5분만이라도!) 너무 힘들면 쉬는 건 어때?")).toBe(false);
  });
  it("이모지는 아무도 안 씀", () => {
    expect(voiceOk("hachiware", "어떻게든 될 거야~ 같이 하자! 💪")).toBe(false);
    expect(voiceOk("hachiware", "어떻게든 될 거야~ 같이 하자!")).toBe(true);
  });
  it("지어낸 팩 id는 거절", () => {
    expect(okTurn({ reply: "같이 하자~", actions: [{ type: "open", pack_id: "current" }] }, "hachiware", ids)).toBe(false);
    expect(okTurn({ reply: "같이 하자~", actions: [{ type: "mix", pack_ids: ["kor-1", "p-eng-1"] }] }, "hachiware", ids)).toBe(false);
    expect(okTurn({ reply: "같이 하자~", actions: [{ type: "open", pack_id: "eng-3" }] }, "hachiware", ids)).toBe(true);
  });
});

describe("글이 다 오면 연결이 닫히길 기다리지 않음", () => {
  it("JSON이 다 온 스트림은 끝 신호 없이도 바로 답", async () => {
    const { vi } = await import("vitest");
    const { generateJson, CHAT_LADDER } = await import("@/lib/server/gemini");
    const enc = new TextEncoder();
    const hang = () =>
      new Response(
        new ReadableStream({
          start(c) {
            c.enqueue(enc.encode(`data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"reply":"같이 하자~"}' }] } }] })}\n\n`));
          },
        }),
        { status: 200 },
      );
    vi.stubGlobal("fetch", vi.fn(async () => hang()));
    const t = Date.now();
    const res = await generateJson<{ reply: string }>({ key: "k", model: CHAT_LADDER[0], models: CHAT_LADDER, system: "s", prompt: "p", schema: {}, onText: () => {}, timeoutMs: 5000 });
    expect(res).toEqual({ ok: true, data: { reply: "같이 하자~" } });
    expect(Date.now() - t).toBeLessThan(1000);
    vi.unstubAllGlobals();
  });
});

describe("AI가 빼먹은 것 채우기 (10-25 채점에서 실제로 빼먹음)", () => {
  it("과목 빼기 말 → 그 과목", async () => {
    const { droppedSubjects } = await import("@/lib/server/teacher");
    expect(droppedSubjects("과학 빼고 한국사 위주로 해줘")).toEqual(["science"]);
    expect(droppedSubjects("사회는 안 할래, 영어 말고")).toEqual(["social", "english"]);
    expect(droppedSubjects("한국사 위주로 해줘")).toEqual([]);
  });
  it("말 속 날짜 → YYYY-MM-DD (연도 없으면 다가오는 날)", async () => {
    const { dateFromText } = await import("@/lib/server/teacher");
    expect(dateFromText("시험 날짜 12월 15일로 바뀌었어", "2026-10-25")).toBe("2026-12-15");
    expect(dateFromText("3/10 시험이야", "2026-10-25")).toBe("2027-03-10");
    expect(dateFromText("2026-12-14", "2026-10-25")).toBe("2026-12-14");
    expect(dateFromText("내일 시험이야", "2026-10-25")).toBeNull();
  });
});
