import { describe, expect, it } from "vitest";
import { checkFiles, copula, fitWithin, KIND_META, MATERIAL_KINDS, object, storagePath, topic } from "@/lib/materials";

const file = (name: string, type: string, size: number) => ({ name, type, size }) as File;

describe("material kinds", () => {
  it("shares textbooks, past exams and notices; keeps notes and workbooks private", () => {
    expect(MATERIAL_KINDS.filter((k) => KIND_META[k].shared)).toEqual(["textbook", "past_exam", "notice"]);
    expect(KIND_META.notes.shared).toBe(false);
    expect(KIND_META.textbook.accepts).toBe("pdf");
    expect(KIND_META.notes.accepts).toBe("photos");
    expect(KIND_META.past_exam.accepts).toBe("either");
  });
});

describe("checkFiles", () => {
  it("accepts one PDF for a textbook", () => {
    expect(checkFiles("textbook", [file("eng.pdf", "application/pdf", 10_000_000)])).toEqual({ ok: true, mode: "pdf" });
  });

  it("refuses nothing, too many photos, oversized PDFs and wrong types", () => {
    expect(checkFiles("notes", [])).toEqual({ ok: false, message: "파일을 골라 주세요." });
    expect(checkFiles("notes", Array.from({ length: 21 }, (_, i) => file(`${i}.jpg`, "image/jpeg", 1)))).toEqual({
      ok: false,
      message: "사진은 한 번에 20장까지 올릴 수 있어요.",
    });
    // over 50MB is fine now (cut on the phone); only truly huge files are refused
    expect(checkFiles("textbook", [file("big.pdf", "application/pdf", 60_000_000)])).toEqual({ ok: true, mode: "pdf" });
    expect(checkFiles("textbook", [file("huge.pdf", "application/pdf", 700 * 1024 * 1024)])).toEqual({
      ok: false,
      message: "PDF가 너무 커요 (600MB까지). 시험 범위 쪽만 따로 저장해서 올려 주세요.",
    });
    expect(checkFiles("textbook", [file("a.jpg", "image/jpeg", 1)])).toEqual({ ok: false, message: "교과서는 PDF로 올려 주세요." });
    expect(checkFiles("notes", [file("a.pdf", "application/pdf", 1)])).toEqual({ ok: false, message: "필기는 사진으로 올려 주세요." });
    expect(checkFiles("past_exam", [file("a.pdf", "application/pdf", 1), file("b.pdf", "application/pdf", 1)])).toEqual({
      ok: false,
      message: "PDF는 한 번에 하나만 올릴 수 있어요.",
    });
    expect(checkFiles("past_exam", [file("a.pdf", "application/pdf", 1), file("b.jpg", "image/jpeg", 1)])).toEqual({
      ok: false,
      message: "PDF와 사진은 따로 올려 주세요.",
    });
  });

  it("accepts iPhone photos (heic) because they are converted before upload", () => {
    expect(checkFiles("notes", [file("a.heic", "image/heic", 3_000_000), file("b.png", "image/png", 1)])).toEqual({ ok: true, mode: "photos" });
  });
});

describe("fitWithin", () => {
  it("shrinks the long side to the limit and keeps the ratio", () => {
    expect(fitWithin(4032, 3024, 1600)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(3024, 4032, 1600)).toEqual({ width: 1200, height: 1600 });
  });
  it("never enlarges", () => {
    expect(fitWithin(800, 600, 1600)).toEqual({ width: 800, height: 600 });
  });
});

describe("storagePath", () => {
  it("puts files in the owner's folder", () => {
    expect(storagePath("u1", "m1", 3, "jpg")).toBe("u/u1/m1/3.jpg");
  });
});

describe("topic particle", () => {
  it("uses 은 after a final consonant and 는 otherwise", () => {
    expect(topic("문제집")).toBe("문제집은");
    expect(topic("필기")).toBe("필기는");
    expect(topic("교과서")).toBe("교과서는");
  });
});

describe("other particles", () => {
  it("picks 을/를 and 이에요/예요", () => {
    expect(object("교과서")).toBe("교과서를");
    expect(object("문제집")).toBe("문제집을");
    expect(copula("교과서")).toBe("교과서예요");
    expect(copula("기출 시험지")).toBe("기출 시험지예요");
    expect(copula("문제집")).toBe("문제집이에요");
  });
});
