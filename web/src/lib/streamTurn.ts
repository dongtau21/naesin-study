const COOL_KEY = "ai-cool";
/** 서버가 알려 준 '지금 느린 AI 모델' (서버가 새로 떠도 다음 채팅에서 바로 건너뛰게) */
function loadCool(): unknown {
  try {
    return JSON.parse(localStorage.getItem(COOL_KEY) ?? "null");
  } catch {
    return null;
  }
}
function saveCool(cool: unknown) {
  try {
    if (cool && typeof cool === "object") localStorage.setItem(COOL_KEY, JSON.stringify(cool));
  } catch {
    // 저장이 막힌 기기: 서버가 기억하는 동안만
  }
}

/**
 * 채팅 한 턴을 스트리밍으로 (서버는 lib/server/ndjson): 답 글자가 오는 대로 onText, 끝나면 결과.
 * 서버가 한 번에 JSON으로 답하면(오류 등) 그걸 그대로.
 */
export async function streamTurn<T extends object>(url: string, body: object, onText: (soFar: string) => void): Promise<T | { ok: false; reason: string }> {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...body, stream: true, cool: loadCool() }) });
  if (!r.body || !r.headers.get("content-type")?.includes("ndjson")) return (await r.json()) as T;
  const reader = r.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  let end: T | null = null;
  const line = (l: string) => {
    if (!l.trim()) return;
    const o = JSON.parse(l) as { t: string; v?: string };
    if (o.t === "text") onText(o.v ?? "");
    else if (o.t === "end") {
      end = o as unknown as T;
      saveCool((o as { cool?: unknown }).cool);
    }
  };
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split("\n");
    buf = lines.pop() ?? "";
    lines.forEach(line);
  }
  line(buf);
  return end ?? { ok: false, reason: "failed" };
}
