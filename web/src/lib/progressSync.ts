// 진도 = this device's copy (localStorage pack-session:<id>) + the server's copy (/api/study/progress).
// Each copy carries `t` (when it was last changed); the newer one wins, so 폰·아이패드 continue each other.
import { packKey } from "@/lib/packSteps";

type Stamped = { t?: number; done?: string };
const timers = new Map<string, ReturnType<typeof setTimeout>>();

/** Send one pack's progress to the server a moment after the last change (one request per burst). */
export function pushProgress(id: string, data: Stamped) {
  clearTimeout(timers.get(id));
  timers.set(
    id,
    setTimeout(() => {
      timers.delete(id);
      fetch("/api/study/progress", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ packId: id, data }), keepalive: true }).catch(() => {});
    }, 1200),
  );
}

/** Bring the server's copies down where they are newer than this device's. Resolves when done (or failed). */
export async function pullProgress(ids: string[]): Promise<void> {
  try {
    const res = await fetch("/api/study/progress", { cache: "no-store" });
    const body = (await res.json()) as { ok: boolean; progress?: Record<string, Stamped> };
    if (!body.ok || !body.progress) return;
    for (const id of ids) {
      const remote = body.progress[id];
      if (!remote) {
        const raw = localStorage.getItem(packKey(id));
        if (raw) pushProgress(id, JSON.parse(raw) as Stamped);
        continue;
      }
      const raw = localStorage.getItem(packKey(id));
      const local = raw ? (JSON.parse(raw) as Stamped) : null;
      if (!local || (remote.t ?? 0) > (local.t ?? 0)) {
        localStorage.setItem(packKey(id), JSON.stringify(remote));
        // AI 어시스턴트가 "다시 하기"로 돌린 팩은 끝 표시도 지운다
        if (remote.done) localStorage.setItem(`pack-done:${id}`, remote.done);
        else localStorage.removeItem(`pack-done:${id}`);
      } else if ((local.t ?? 0) > (remote.t ?? 0)) pushProgress(id, local);
    }
  } catch {}
}
