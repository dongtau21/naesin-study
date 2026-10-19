// 팩 공부 기록을 모아 보낸다 (POST /api/study/activity). 시간 = 직전 기록부터 지금까지, 자리 비움은 잘라 낸다.
type Event = { kind: "step" | "answer"; correct?: boolean; ms: number };

/** A step longer than this is someone who walked away — count only this much. */
const STEP_CAP = 10 * 60_000;
const ANSWER_CAP = 5 * 60_000;

let queue: Event[] = [];
let packId = "";
let last = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

function flush() {
  clearTimeout(timer);
  if (!queue.length || !packId) return;
  const body = JSON.stringify({ packId, events: queue });
  queue = [];
  fetch("/api/study/activity", { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true }).catch(() => {});
}

/** Start the clock for a pack session (and send what's left when the page goes away). */
export function startActivity(id: string): () => void {
  flush();
  packId = id;
  last = Date.now();
  const away = () => {
    if (document.visibilityState === "hidden") flush();
  };
  document.addEventListener("visibilitychange", away);
  window.addEventListener("pagehide", flush);
  return () => {
    document.removeEventListener("visibilitychange", away);
    window.removeEventListener("pagehide", flush);
    flush();
  };
}

export function logActivity(kind: "step" | "answer", correct?: boolean) {
  const now = Date.now();
  const ms = Math.min(now - last, kind === "step" ? STEP_CAP : ANSWER_CAP);
  last = now;
  queue.push({ kind, correct, ms });
  clearTimeout(timer);
  timer = setTimeout(flush, 4000);
}
