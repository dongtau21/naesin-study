/**
 * 채팅 답을 글자가 오는 대로: 한 줄에 JSON 하나 — {"t":"text","v":지금까지 답} … 마지막 {"t":"end", ...결과}.
 * 화면 쪽은 lib/streamTurn.
 */
export function ndjson(run: (onText: (v: string) => void) => Promise<object>): Response {
  const enc = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(ctl) {
      const send = (o: unknown) => {
        try {
          ctl.enqueue(enc.encode(`${JSON.stringify(o)}\n`));
        } catch {
          // the student left: nothing to send to
        }
      };
      try {
        send({ t: "end", ...(await run((v) => send({ t: "text", v }))) });
      } catch {
        send({ t: "end", ok: false, reason: "failed" });
      }
      try {
        ctl.close();
      } catch {
        // already closed
      }
    },
  });
  return new Response(body, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
}
