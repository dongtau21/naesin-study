import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { chunkPath, splitRange } from "@/lib/server/pdf";

async function makePdf(pages: number) {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) doc.addPage([200, 200]);
  return doc.save();
}

describe("splitRange", () => {
  it("cuts only the exam range into 10-page pieces", async () => {
    const res = await splitRange(await makePdf(150), 80, 132);
    if (!res.ok) throw new Error("expected ok");
    expect(res.pageCount).toBe(150);
    expect([res.from, res.to]).toEqual([80, 132]);
    expect(res.chunks).toHaveLength(6);
    const sizes = await Promise.all(res.chunks.map(async (c) => (await PDFDocument.load(c)).getPageCount()));
    expect(sizes).toEqual([10, 10, 10, 10, 10, 3]);
  });

  it("uses the whole document without a range and clamps a range past the end", async () => {
    const all = await splitRange(await makePdf(12), null, null);
    expect(all.ok && [all.from, all.to, all.chunks.length]).toEqual([1, 12, 2]);
    const clamped = await splitRange(await makePdf(12), 5, 99);
    expect(clamped.ok && [clamped.from, clamped.to]).toEqual([5, 12]);
  });

  it("explains a range entirely past the end, and a broken file", async () => {
    expect(await splitRange(await makePdf(10), 50, 60)).toEqual({ ok: false, reason: "range" });
    expect(await splitRange(new TextEncoder().encode("not a pdf"), null, null)).toEqual({ ok: false, reason: "pdf" });
  });
});

describe("chunkPath", () => {
  it("keeps pieces next to the original", () => {
    expect(chunkPath("u1", "m1", 2)).toBe("u/u1/m1/c2.pdf");
  });
});
