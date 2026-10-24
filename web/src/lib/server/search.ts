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

/** 페이지 글 (앞부분만). 못 가져오면 "" */
export async function pageText(url: string, max = 5000): Promise<string> {
  try {
    const res = await fetch(url, { headers: { "user-agent": "Mozilla/5.0 (compatible; naesin-study)" }, signal: AbortSignal.timeout(8_000) });
    if (!res.ok || !(res.headers.get("content-type") ?? "").includes("html")) return "";
    return strip(await res.text()).slice(0, max);
  } catch {
    return "";
  }
}
