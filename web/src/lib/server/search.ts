// 무료 웹 검색 (키 없음): DuckDuckGo HTML 결과 → 위쪽 몇 페이지의 글을 가져와 AI가 읽게 한다.
// Gemini 무료 키는 구글 검색 붙이기가 막혀 있어서(10-24 확인: 429) 이걸 쓴다. 대학 찾기(입결)용.

export type Hit = { title: string; url: string; snippet: string };

const strip = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();

/** DuckDuckGo가 결과 주소를 /l/?uddg=<진짜 주소>로 감싸 줄 때가 있어 풀어 준다 */
function realUrl(href: string): string {
  try {
    const u = new URL(href, "https://duckduckgo.com");
    return u.searchParams.get("uddg") ?? u.href;
  } catch {
    return href;
  }
}

export async function webSearch(q: string, n = 6): Promise<Hit[]> {
  try {
    const res = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}&kl=kr-kr`, { headers: { "user-agent": "Mozilla/5.0 (compatible; naesin-study)" }, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return [];
    const html = await res.text();
    return [...html.matchAll(/class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?class="result__snippet"[^>]*>([\s\S]*?)<\/a>/g)]
      .slice(0, n)
      .map((m) => ({ url: realUrl(m[1]), title: strip(m[2]).slice(0, 100), snippet: strip(m[3]).slice(0, 300) }));
  } catch {
    return [];
  }
}

const PDF_MAX_BYTES = 15 * 1024 * 1024;

/**
 * 페이지 글 (앞부분만). 못 가져오면 "".
 * PDF(대학 입학처가 올리는 입시결과 원본)도 읽는다: 글자를 뽑아서, focus 낱말(대학·학과 이름)이 나오는 쪽을 먼저.
 */
export async function pageText(url: string, max = 5000, focus: string[] = []): Promise<string> {
  try {
    const res = await fetch(url, { headers: { "user-agent": "Mozilla/5.0 (compatible; naesin-study)" }, signal: AbortSignal.timeout(12_000) });
    if (!res.ok) return "";
    const type = res.headers.get("content-type") ?? "";
    // 입학처 다운로드 주소는 종류를 안 알려 주는 일이 많다(octet-stream) → 앞 글자 %PDF로 확인
    if (!type.includes("html")) {
      const size = Number(res.headers.get("content-length") ?? 0);
      if (size > PDF_MAX_BYTES) return "";
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (bytes.length > PDF_MAX_BYTES || String.fromCharCode(...bytes.slice(0, 4)) !== "%PDF") return "";
      const { pageTexts } = await import("./pdf");
      const pages = (await pageTexts(bytes)) ?? [];
      return pdfFocus(pages, focus, max);
    }
    return strip(await res.text()).slice(0, max);
  } catch {
    return "";
  }
}

/** 등급처럼 생긴 숫자 (1.98 · 2.4) — 입시결과 표 줄을 알아보는 표시 */
const GRADE_NUM = /(?:^|\s)[1-9]\.\d{1,2}(?=\s|$)/g;

/**
 * 큰 입시결과 PDF에서 필요한 곳만: focus 낱말(학과·대학) 둘레 글 중 등급 숫자가 많은 부분을 먼저,
 * 그 쪽 머리(표 제목·열 이름)도 같이. 맞는 데가 없으면 등급 숫자가 많은 쪽부터.
 */
export function pdfFocus(pages: string[], focus: string[], max: number): string {
  const flat = pages.map((p) => p.replace(/\s+/g, " "));
  const words = [...new Set(focus.map((w) => w.trim()).filter((w) => w.length >= 2))].sort((a, b) => b.length - a.length);
  type Win = { page: number; from: number; to: number; score: number };
  const wins: Win[] = [];
  flat.forEach((t, page) => {
    for (const w of words) {
      for (let at = t.indexOf(w); at >= 0 && wins.length < 400; at = t.indexOf(w, at + w.length)) {
        const from = Math.max(0, at - 350);
        const to = Math.min(t.length, at + 650);
        const nums = (t.slice(from, to).match(GRADE_NUM) ?? []).length;
        wins.push({ page, from, to, score: nums * 2 + (w.length >= 4 ? 3 : 0) + (/70\s?%|70%\s?cut|컷/i.test(t.slice(from, to)) ? 4 : 0) });
      }
    }
  });
  const used: Win[] = [];
  for (const w of wins.sort((a, b) => b.score - a.score)) {
    if (w.score < 2) break;
    if (used.some((u) => u.page === w.page && w.from < u.to && w.to > u.from)) continue;
    used.push(w);
  }
  let out = "";
  const heads = new Set<number>();
  for (const w of used) {
    if (out.length >= max) break;
    if (!heads.has(w.page)) {
      heads.add(w.page);
      out += `\n[PDF ${w.page + 1}쪽 머리] ${flat[w.page].slice(0, 260)}`;
    }
    out += `\n[PDF ${w.page + 1}쪽] …${flat[w.page].slice(w.from, w.to)}…`;
  }
  if (!out) {
    const order = flat.map((t, i) => ({ t, i, n: (t.match(GRADE_NUM) ?? []).length })).sort((a, b) => b.n - a.n || a.i - b.i);
    for (const { t, i } of order) {
      if (out.length >= max) break;
      out += `\n[PDF ${i + 1}쪽] ${t}`;
    }
  }
  return out.slice(0, max);
}
