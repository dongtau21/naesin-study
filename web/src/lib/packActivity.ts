// 팩 공부 기록을 모아 보낸다 (POST /api/study/activity). 시간 = 직전 기록부터 지금까지, 자리 비움은 잘라 낸다.
type Event = { kind: "step" | "answer"; correct?: boolean; ms: number };

/** A step longer than this is someone who walked away — count only this much. */
const STEP_CAP = 10 * 60_000;
const ANSWER_CAP = 5 * 60_000;

let queue: Event[] = [];
let packId = "";
let last = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
/** 10분 넘게 나갔다 오면 '이어서 할까요?' (나간 시간은 공부 시간에서 뺀다) */
export const AWAY_ASK_MS = 10 * 60_000;
export const RESUME_EVENT = "pack-resume";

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
  let hiddenAt = 0;
  const away = () => {
    if (document.visibilityState === "hidden") {
      hiddenAt = Date.now();
      flush();
      return;
    }
    if (!hiddenAt) return;
    const gone = Date.now() - hiddenAt;
    hiddenAt = 0;
    if (gone < AWAY_ASK_MS) return;
    last += gone; // 나가 있던 시간은 다음 기록에 안 들어가게
    window.dispatchEvent(new CustomEvent(RESUME_EVENT, { detail: { minutes: Math.round(gone / 60_000) } }));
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
