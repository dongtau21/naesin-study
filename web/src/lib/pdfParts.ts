// Big PDFs (a whole textbook is often 100MB+) are cut on the phone before uploading: only the exam range,
// in parts that fit Storage's 50MB-per-file limit. Parts start on 10-page boundaries from the range start,
// so the server's 10-page reading pieces line up across parts.
import { MAX_PDF_BYTES } from "./materials";
export { MAX_SOURCE_PDF_BYTES } from "./materials";

export const PART_TARGET_BYTES = 40 * 1024 * 1024;
export const PART_ALIGN = 10;

export type PageSpan = { from: number; to: number };

/** Pages from..to cut into spans of about PART_TARGET_BYTES each (by the average page size), aligned to 10 pages. */
export function planParts(span: PageSpan, fileBytes: number, pageCount: number): PageSpan[] {
  const perPage = fileBytes / Math.max(1, pageCount);
  const fit = Math.floor(PART_TARGET_BYTES / Math.max(1, perPage));
  const size = Math.max(PART_ALIGN, Math.floor(fit / PART_ALIGN) * PART_ALIGN);
  const out: PageSpan[] = [];
  for (let from = span.from; from <= span.to; from += size) out.push({ from, to: Math.min(from + size - 1, span.to) });
  return out;
}

/** A part that came out too big anyway: halve it, staying on 10-page boundaries. Null if it can't be split. */
export function halve(span: PageSpan): [PageSpan, PageSpan] | null {
  const pages = span.to - span.from + 1;
  if (pages <= PART_ALIGN) return null;
  const blocks = Math.ceil(pages / PART_ALIGN);
  const cut = span.from + Math.floor(blocks / 2) * PART_ALIGN - 1;
  return [
    { from: span.from, to: cut },
    { from: cut + 1, to: span.to },
  ];
}

export const fitsOneFile = (bytes: number) => bytes <= MAX_PDF_BYTES;
