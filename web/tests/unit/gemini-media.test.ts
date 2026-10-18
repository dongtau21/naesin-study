import { afterEach, describe, expect, it, vi } from "vitest";
import { generateJson, MODEL_MAIN, uploadFile } from "@/lib/server/gemini";

afterEach(() => vi.unstubAllGlobals());

const ok = (body: unknown, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status: 200, headers });

describe("generateJson with media", () => {
  it("puts photos and files before the text prompt", async () => {
    const fetchMock = vi.fn().mockResolvedValue(ok({ candidates: [{ content: { parts: [{ text: "{}" }] } }] }));
    vi.stubGlobal("fetch", fetchMock);
    await generateJson({
      key: "k",
      model: MODEL_MAIN,
      system: "s",
      prompt: "읽어줘",
      schema: {},
      parts: [{ inline: { mime: "image/jpeg", base64: "AAA" } }, { file: { mime: "application/pdf", uri: "https://files/abc" } }],
    });
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.contents[0].parts).toEqual([
      { inline_data: { mime_type: "image/jpeg", data: "AAA" } },
      { file_data: { mime_type: "application/pdf", file_uri: "https://files/abc" } },
      { text: "읽어줘" },
    ]);
  });
});

describe("uploadFile", () => {
  it("does the resumable start → upload,finalize dance and waits until ACTIVE", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("", { status: 200, headers: { "x-goog-upload-url": "https://upload/session" } }))
      .mockResolvedValueOnce(ok({ file: { name: "files/abc", uri: "https://files/abc", state: "PROCESSING" } }))
      .mockResolvedValueOnce(ok({ name: "files/abc", uri: "https://files/abc", state: "ACTIVE", expirationTime: "2026-10-20T10:00:00Z" }));
    vi.stubGlobal("fetch", fetchMock);
    const res = await uploadFile("k", new Uint8Array([1, 2, 3]), "application/pdf", "eng.pdf", { pollMs: 0 });
    expect(res).toEqual({ ok: true, uri: "https://files/abc", expiresAt: "2026-10-20T10:00:00Z" });
    const [startUrl, startInit] = fetchMock.mock.calls[0];
    expect(String(startUrl)).toContain("/upload/v1beta/files");
    expect(String(startUrl)).not.toContain("key=");
    expect(startInit.headers["X-Goog-Upload-Protocol"]).toBe("resumable");
    expect(startInit.headers["X-Goog-Upload-Command"]).toBe("start");
    expect(startInit.headers["X-Goog-Upload-Header-Content-Length"]).toBe("3");
    const [, uploadInit] = fetchMock.mock.calls[1];
    expect(uploadInit.headers["X-Goog-Upload-Command"]).toBe("upload, finalize");
  });

  it("reports quota and invalid keys", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 429 })));
    expect(await uploadFile("k", new Uint8Array([1]), "application/pdf", "a.pdf")).toEqual({ ok: false, reason: "quota" });
  });

  it("gives up when processing fails", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("", { status: 200, headers: { "x-goog-upload-url": "https://upload/session" } }))
      .mockResolvedValueOnce(ok({ file: { name: "files/abc", uri: "u", state: "FAILED" } }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await uploadFile("k", new Uint8Array([1]), "application/pdf", "a.pdf", { pollMs: 0 })).toEqual({ ok: false, reason: "failed" });
  });
});
