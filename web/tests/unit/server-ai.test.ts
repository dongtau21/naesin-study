import { randomBytes } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { decryptSecret, encryptSecret } from "@/lib/server/crypto";
import { generateJson, MODEL_LITE, MODEL_MAIN, verifyKey } from "@/lib/server/gemini";

const secret = randomBytes(32).toString("base64");

afterEach(() => vi.unstubAllGlobals());

describe("crypto", () => {
  it("round-trips a key", () => {
    const parts = encryptSecret("AIzaSy-test-key", secret);
    expect(parts.ciphertext).not.toContain("AIzaSy");
    expect(decryptSecret(parts, secret)).toBe("AIzaSy-test-key");
  });

  it("refuses tampered data", () => {
    const parts = encryptSecret("AIzaSy-test-key", secret);
    const flipped = Buffer.from(parts.ciphertext, "base64");
    flipped[0] ^= 1;
    expect(() => decryptSecret({ ...parts, ciphertext: flipped.toString("base64") }, secret)).toThrow();
  });

  it("refuses a different secret", () => {
    const parts = encryptSecret("AIzaSy-test-key", secret);
    expect(() => decryptSecret(parts, randomBytes(32).toString("base64"))).toThrow();
  });
});

describe("gemini", () => {
  it("uses the confirmed free-tier models", () => {
    expect(MODEL_MAIN).toBe("gemini-3.8-flash");
    expect(MODEL_LITE).toBe("gemini-3.5-flash-lite");
  });

  it.each([
    [200, "ok"],
    [400, "invalid"],
    [401, "invalid"],
    [403, "invalid"],
    [429, "quota"],
    [500, "network"],
  ])("verifyKey maps HTTP %i to %s", async (status, expected) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status })));
    expect(await verifyKey("k")).toBe(expected);
  });

  it("verifyKey sends the key in a header, never in the URL", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await verifyKey("secret-key");
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).not.toContain("secret-key");
    expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe("secret-key");
  });

  it("verifyKey reports network when fetch throws", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    expect(await verifyKey("k")).toBe("network");
  });

  it("generateJson returns the parsed JSON from the first candidate", async () => {
    const body = { candidates: [{ content: { parts: [{ text: '{"a":1}' }] } }] };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status: 200 })));
    expect(await generateJson({ key: "k", model: MODEL_MAIN, system: "s", prompt: "p", schema: {} })).toEqual({ ok: true, data: { a: 1 } });
  });

  it("generateJson reports failed when the text is not JSON", async () => {
    const body = { candidates: [{ content: { parts: [{ text: "not json" }] } }] };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status: 200 })));
    expect(await generateJson({ key: "k", model: MODEL_MAIN, system: "s", prompt: "p", schema: {} })).toEqual({ ok: false, reason: "failed" });
  });

  it("generateJson reports quota on 429", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 429 })));
    expect(await generateJson({ key: "k", model: MODEL_MAIN, system: "s", prompt: "p", schema: {} })).toEqual({ ok: false, reason: "quota" });
  });
});
