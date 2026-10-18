import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const upload = vi.fn();
vi.mock("@/lib/supabase/client", () => ({
  createBrowserSupabase: () => ({ storage: { from: () => ({ upload }) } }),
}));
vi.mock("@/lib/materials", async (orig) => ({
  ...(await orig<typeof import("@/lib/materials")>()),
  shrinkImage: async (f: File) => new Blob([new Uint8Array(f.size > 10 ? 10 : f.size)], { type: "image/jpeg" }),
}));

import { PDFDocument } from "pdf-lib";
import { uploadMaterial } from "@/lib/uploadClient";

async function realPdf(pages: number, name = "book.pdf") {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) doc.addPage([100, 100]);
  return new File([(await doc.save()) as BlobPart], name, { type: "application/pdf" });
}

const pdf = new File([new Uint8Array(100)], "eng.pdf", { type: "application/pdf" });
const photo = (n: number) => new File([new Uint8Array(50)], `${n}.jpg`, { type: "image/jpeg" });

function api(...responses: unknown[]) {
  const fetchMock = vi.fn();
  responses.forEach((r) => fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(r))));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => {
  upload.mockReset();
  upload.mockResolvedValue({ error: null });
});
afterEach(() => vi.unstubAllGlobals());

describe("uploadMaterial", () => {
  it("creates the row, uploads photos shrunk and numbered from 1, then confirms", async () => {
    const fetchMock = api({ ok: true, id: "m1", ownerId: "u1" }, { ok: true });
    const progress: number[] = [];
    const res = await uploadMaterial({ kind: "notes", subject: "science", title: "필기", files: [photo(1), photo(2)], onProgress: (p) => progress.push(p) });
    expect(res).toEqual({ ok: true, id: "m1" });
    const created = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(created).toMatchObject({ kind: "notes", mime: "image/jpeg", fileCount: 2, bytes: 20 });
    expect(upload.mock.calls.map((c) => c[0])).toEqual(["u/u1/m1/1.jpg", "u/u1/m1/2.jpg"]);
    expect(String(fetchMock.mock.calls[1][0])).toBe("/api/materials/m1/uploaded");
    expect(progress.at(-1)).toBe(100);
  });

  it("uploads a small PDF without a range as it is", async () => {
    const fetchMock = api({ ok: true, id: "m2", ownerId: "u1" }, { ok: true });
    await uploadMaterial({ kind: "textbook", subject: "english", title: "교과서", files: [pdf] });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ mime: "application/pdf", bytes: 100, fileCount: 1, rangeFrom: null });
    expect(upload.mock.calls[0][0]).toBe("u/u1/m2/1.pdf");
  });

  it("with a range, only those pages go up (cut on the phone), keeping the original page numbers", async () => {
    const fetchMock = api({ ok: true, id: "m4", ownerId: "u1" }, { ok: true });
    const stages: string[] = [];
    const res = await uploadMaterial({ kind: "textbook", subject: "english", title: "교과서", files: [await realPdf(200)], range: { from: 80, to: 132 }, onStage: (s) => stages.push(s) });
    expect(res.ok).toBe(true);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ fileCount: 1, rangeFrom: 80, rangeTo: 132 });
    const sent = upload.mock.calls[0][1] as Blob;
    expect((await PDFDocument.load(await sent.arrayBuffer())).getPageCount()).toBe(53);
    expect(stages).toEqual(["cutting", "uploading"]);
  });

  it("a range past the end of the PDF is caught before uploading", async () => {
    const fetchMock = api();
    const res = await uploadMaterial({ kind: "textbook", subject: "english", title: "교과서", files: [await realPdf(30)], range: { from: 80, to: 132 } });
    expect(res).toEqual({ ok: false, message: "이 PDF는 30쪽까지 있어요. 범위를 다시 확인해 주세요." });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses bad files before touching the server", async () => {
    const fetchMock = api();
    expect(await uploadMaterial({ kind: "textbook", subject: "english", title: "x", files: [photo(1)] })).toEqual({
      ok: false,
      message: "교과서는 PDF로 올려 주세요.",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("removes the half-made material when a file fails to upload", async () => {
    const fetchMock = api({ ok: true, id: "m3", ownerId: "u1" }, { ok: true });
    upload.mockResolvedValueOnce({ error: { message: "network" } });
    const res = await uploadMaterial({ kind: "notes", subject: "science", title: "필기", files: [photo(1)] });
    expect(res).toEqual({ ok: false, message: "올리지 못했어요. 인터넷을 확인하고 다시 시도해 주세요." });
    expect(fetchMock.mock.calls[1][0]).toBe("/api/materials/m3");
    expect(fetchMock.mock.calls[1][1].method).toBe("DELETE");
  });
});
