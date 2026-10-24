import { afterEach, describe, expect, it, vi } from "vitest";
import { generateJson, MAIN_LADDER, MODEL_MAIN, resetCooling } from "@/lib/server/gemini";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {} }) }));
afterEach(() => (vi.unstubAllGlobals(), resetCooling()));

const dayLimit = () =>
  new Response(JSON.stringify({ error: { details: [{ violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier" }] }] } }), { status: 429 });
const minuteLimit = () =>
  new Response(JSON.stringify({ error: { details: [{ violations: [{ quotaId: "GenerateRequestsPerMinutePerProjectPerModel-FreeTier" }] }] } }), { status: 429 });
const answer = () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"a":1}' }] } }] }), { status: 200 });
const call = () => generateJson<{ a: number }>({ key: "k", model: MODEL_MAIN, system: "s", prompt: "p", schema: {} });

describe("gemini ladder", () => {
  it("goes to the next model when one's daily limit is used up, and skips models the key isn't offered", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(dayLimit()).mockResolvedValueOnce(new Response("{}", { status: 404 })).mockResolvedValueOnce(answer());
    vi.stubGlobal("fetch", fetchMock);
    expect(await call()).toEqual({ ok: true, data: { a: 1 } });
    expect(String(fetchMock.mock.calls[2][0])).toContain(MAIN_LADDER[2]);
  });

  it("says rate when only per-minute limits were hit, quota when a daily one was", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => minuteLimit()));
    expect(await call()).toEqual({ ok: false, reason: "rate" });
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => dayLimit()));
    expect(await call()).toEqual({ ok: false, reason: "quota" });
  });

  it("walks to the next model on a broken answer, at most 3 tries", async () => {
    const broken = vi.fn().mockResolvedValueOnce(new Response("oops", { status: 500 })).mockResolvedValueOnce(answer());
    vi.stubGlobal("fetch", broken);
    expect(await call()).toEqual({ ok: true, data: { a: 1 } });
    expect(String(broken.mock.calls[1][0])).toContain(MAIN_LADDER[1]);
    const fetchMock = vi.fn().mockImplementation(async () => new Response("oops", { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await call()).toEqual({ ok: false, reason: "failed" });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("skips a model that is overloaded (503) for every key and goes on down the ladder", async () => {
    const busy = () => new Response(JSON.stringify({ error: { code: 503, message: "high demand" } }), { status: 503 });
    const fetchMock = vi.fn().mockResolvedValueOnce(busy()).mockResolvedValueOnce(busy()).mockResolvedValueOnce(busy()).mockResolvedValueOnce(answer());
    vi.stubGlobal("fetch", fetchMock);
    expect(await call()).toEqual({ ok: true, data: { a: 1 } });
    expect(String(fetchMock.mock.calls[3][0])).toContain(MAIN_LADDER[3]);
  });

  it("with hedgeMs, a slow model doesn't hold the answer: the next model is asked too and the first answer wins", async () => {
    const slow = (_u: unknown, init: { signal: AbortSignal }) => new Promise<Response>((_r, rej) => init.signal.addEventListener("abort", () => rej(new Error("aborted"))));
    const fetchMock = vi.fn().mockImplementationOnce(slow).mockResolvedValueOnce(answer());
    vi.stubGlobal("fetch", fetchMock);
    const t = Date.now();
    expect(await generateJson<{ a: number }>({ key: "k", model: MODEL_MAIN, system: "s", prompt: "p", schema: {}, hedgeMs: 30 })).toEqual({ ok: true, data: { a: 1 } });
    expect(Date.now() - t).toBeLessThan(2000);
    expect(String(fetchMock.mock.calls[1][0])).toContain(MAIN_LADDER[1]);
    expect((fetchMock.mock.calls[0][1] as { signal: AbortSignal }).signal.aborted).toBe(true);
  });

  const slow = (_u: unknown, init: { signal: AbortSignal }) => new Promise<Response>((_r, rej) => init.signal.addEventListener("abort", () => rej(new Error("aborted"))));
  const sse = (...texts: string[]) => new Response(texts.map((t) => `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: t }] } }] })}\n\n`).join(""), { status: 200 });

  it("with hedgeMax 3, two hanging models don't hold the chat: the third answers", async () => {
    const fetchMock = vi.fn().mockImplementationOnce(slow).mockImplementationOnce(slow).mockResolvedValueOnce(answer());
    vi.stubGlobal("fetch", fetchMock);
    expect(await generateJson<{ a: number }>({ key: "k", model: MODEL_MAIN, system: "s", prompt: "p", schema: {}, hedgeMs: 20, hedgeMax: 3 })).toEqual({ ok: true, data: { a: 1 } });
    expect(String(fetchMock.mock.calls[2][0])).toContain(MAIN_LADDER[2]);
  });

  it("streams: text arrives as it comes, the first model to speak leads and slower ones rest", async () => {
    const fetchMock = vi.fn().mockImplementationOnce(slow).mockResolvedValueOnce(sse('{"reply": "와아', '…!"}'));
    vi.stubGlobal("fetch", fetchMock);
    const seen: string[] = [];
    const res = await generateJson<{ reply: string }>({ key: "k", model: MODEL_MAIN, system: "s", prompt: "p", schema: {}, hedgeMs: 20, onText: (t) => seen.push(t) });
    expect(res).toEqual({ ok: true, data: { reply: "와아…!" } });
    expect(seen).toEqual(['{"reply": "와아', '{"reply": "와아…!"}']);
    expect(String(fetchMock.mock.calls[1][0])).toContain("streamGenerateContent");
    expect((fetchMock.mock.calls[0][1] as { signal: AbortSignal }).signal.aborted).toBe(true);
    // the hanging model rests: the next chat starts with the one that answered
    fetchMock.mockResolvedValueOnce(sse('{"reply": "또"}'));
    await generateJson({ key: "k", model: MODEL_MAIN, system: "s", prompt: "p", schema: {}, onText: () => {} });
    expect(String(fetchMock.mock.calls[2][0])).toContain(MAIN_LADDER[1]);
  });

  it("a model that has started thinking (thought summary arrived) is waited for, not hedged", async () => {
    const enc = new TextEncoder();
    const chunk = (part: object) => enc.encode(`data: ${JSON.stringify({ candidates: [{ content: { parts: [part] } }] })}\n\n`);
    const thinking = () =>
      new Response(
        new ReadableStream({
          async start(c) {
            c.enqueue(chunk({ text: "생각 중", thought: true }));
            await new Promise((r) => setTimeout(r, 120));
            c.enqueue(chunk({ text: '{"a":1}' }));
            c.close();
          },
        }),
        { status: 200 },
      );
    const fetchMock = vi.fn().mockImplementationOnce(async () => thinking());
    vi.stubGlobal("fetch", fetchMock);
    expect(await generateJson<{ a: number }>({ key: "k", model: MODEL_MAIN, system: "s", prompt: "p", schema: {}, thinking: "low", hedgeMs: 20 })).toEqual({ ok: true, data: { a: 1 } });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse((fetchMock.mock.calls[0][1] as { body: string }).body).generationConfig.thinkingConfig.includeThoughts).toBe(true);
  });
});

describe("cooling memory handed to the device", () => {
  it("gives back only resting models, and takes back only known models within 10 minutes", async () => {
    const { adoptCooling, coolingNow } = await import("@/lib/server/gemini");
    const now = Date.now();
    adoptCooling({ [MAIN_LADDER[0]]: now + 60_000, "evil-model": now + 60_000, [MAIN_LADDER[1]]: now + 99 * 60_000, [MAIN_LADDER[2]]: now - 1 });
    const c = coolingNow();
    expect(Object.keys(c).sort()).toEqual([MAIN_LADDER[0], MAIN_LADDER[1]].sort());
    expect(c[MAIN_LADDER[1]]).toBeLessThanOrEqual(Date.now() + 10 * 60_000);
    adoptCooling("junk");
    adoptCooling(null);
    // the resting model is tried last on the next call
    const fetchMock = vi.fn().mockImplementation(async () => answer());
    vi.stubGlobal("fetch", fetchMock);
    await call();
    expect(String(fetchMock.mock.calls[0][0])).toContain(MAIN_LADDER[2]);
  });
});
