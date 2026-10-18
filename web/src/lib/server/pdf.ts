import { PDFDocument } from "pdf-lib";

export const PAGES_PER_CHUNK = 10;

/**
 * Cut the pages we actually need (the exam range) into small PDFs of 10 pages each, so every AI call
 * sends only those pages instead of the whole book. Pages are 1-based and clamped to the document.
 */
export async function splitRange(
  bytes: Uint8Array,
  rangeFrom: number | null,
  rangeTo: number | null,
): Promise<{ ok: true; pageCount: number; from: number; to: number; chunks: Uint8Array[] } | { ok: false; reason: "pdf" | "range" }> {
  let src: PDFDocument;
  try {
    src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  } catch {
    return { ok: false, reason: "pdf" };
  }
  const pageCount = src.getPageCount();
  const from = Math.max(1, rangeFrom ?? 1);
  const to = Math.min(pageCount, rangeTo ?? pageCount);
  if (from > to) return { ok: false, reason: "range" };

  const chunks: Uint8Array[] = [];
  for (let start = from; start <= to; start += PAGES_PER_CHUNK) {
    const end = Math.min(start + PAGES_PER_CHUNK - 1, to);
    const out = await PDFDocument.create();
    const pages = await out.copyPages(src, Array.from({ length: end - start + 1 }, (_, i) => start - 1 + i));
    pages.forEach((p) => out.addPage(p));
    chunks.push(await out.save());
  }
  return { ok: true, pageCount, from, to, chunks };
}

/** Pages in a PDF, or null if it can't be opened. */
export async function pdfPageCount(bytes: Uint8Array): Promise<number | null> {
  try {
    return (await PDFDocument.load(bytes, { ignoreEncryption: true })).getPageCount();
  } catch {
    return null;
  }
}

export function chunkPath(ownerId: string, materialId: string, k: number) {
  return `u/${ownerId}/${materialId}/c${k}.pdf`;
}

/**
 * The text already inside a PDF (most digital textbooks have it), one string per page — no AI needed.
 * Null when the file has none or it can't be read; then Gemini looks at the pages instead.
 */
export async function pageTexts(bytes: Uint8Array): Promise<string[] | null> {
  try {
    const { extractText } = await import("unpdf");
    const { text } = await extractText(new Uint8Array(bytes), { mergePages: false });
    return text.map((t) => t.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim());
  } catch {
    return null;
  }
}

/** Enough real text to read without looking at the pages: most pages carry Korean/English words, not broken glyphs. */
export function textRich(texts: string[]): boolean {
  if (!texts.length) return false;
  const good = texts.filter((t) => {
    const words = t.replace(/\s/g, "");
    if (words.length < 120) return false;
    const letters = (words.match(/[가-힣a-zA-Z0-9]/g) ?? []).length;
    return letters / words.length >= 0.6; // fonts without a text map come out as symbols
  });
  return good.length >= Math.ceil(texts.length * 0.7);
}

/** Pages as one prompt block, labelled with their real page numbers ("[82쪽]"). Long pages are cut. */
export function pagesBlock(texts: string[], firstPage: number): string {
  return texts.map((t, i) => `[${firstPage + i}쪽]\n${t.slice(0, 4000)}`).join("\n\n");
}
