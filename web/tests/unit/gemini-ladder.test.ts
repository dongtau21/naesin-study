import { afterEach, describe, expect, it, vi } from "vitest";
import { generateJson, MAIN_LADDER, MODEL_MAIN } from "@/lib/server/gemini";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {} }) }));
afterEach(() => vi.unstubAllGlobals());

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
});
