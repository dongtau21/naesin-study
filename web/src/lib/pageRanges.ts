// 시험 범위 as page intervals: "24~40쪽, 52~60쪽" → [{24,40},{52,60}]. Units ("3과~5과", "2단원") aren't pages.

export type PageRange = { from: number; to: number };

export function parsePageRanges(text: string | null | undefined): PageRange[] {
  if (!text) return [];
  const out: PageRange[] = [];
  // a number, optional 쪽/p, a dash or tilde, another number; or a lone "12쪽"/"p.12"
  const re = /(?:p\.?\s*)?(\d{1,4})\s*(쪽|페이지|p)?\s*(?:[~∼\-–—]|부터)\s*(?:p\.?\s*)?(\d{1,4})\s*(쪽|페이지|p|과|단원|장|강)?|(?:p\.?\s*)(\d{1,4})|(\d{1,4})\s*(쪽|페이지)/gi;
  for (const m of text.matchAll(re)) {
    if (m[1] && m[3]) {
      if (m[4] && /과|단원|장|강/.test(m[4])) continue;
      const a = Number(m[1]);
      const b = Number(m[3]);
      if (a > 0 && b > 0) out.push({ from: Math.min(a, b), to: Math.max(a, b) });
    } else {
      const n = Number(m[5] ?? m[6]);
      if (n > 0) out.push({ from: n, to: n });
    }
  }
  return out;
}

export function inRanges(page: number | null | undefined, ranges: PageRange[]): boolean {
  if (!ranges.length || typeof page !== "number") return true; // no page ranges given (or no page): keep
  return ranges.some((r) => page >= r.from && page <= r.to);
}

export function overlaps(from: number, to: number, ranges: PageRange[]): boolean {
  if (!ranges.length) return true;
  return ranges.some((r) => r.from <= to && r.to >= from);
}
