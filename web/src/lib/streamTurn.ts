/**
 * 채팅 한 턴을 스트리밍으로 (서버는 lib/server/ndjson): 답 글자가 오는 대로 onText, 끝나면 결과.
 * 서버가 한 번에 JSON으로 답하면(오류 등) 그걸 그대로.
 */
export async function streamTurn<T extends object>(url: string, body: object, onText: (soFar: string) => void): Promise<T | { ok: false; reason: string }> {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...body, stream: true }) });
  if (!r.body || !r.headers.get("content-type")?.includes("ndjson")) return (await r.json()) as T;
  const reader = r.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  let end: T | null = null;
  const line = (l: string) => {
    if (!l.trim()) return;
    const o = JSON.parse(l) as { t: string; v?: string };
    if (o.t === "text") onText(o.v ?? "");
    else if (o.t === "end") end = o as unknown as T;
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
