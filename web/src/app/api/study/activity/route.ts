import { getPack } from "@/lib/server/packs";
import { PROJECT_ID } from "@/lib/server/projects";
import { REVIEW_ID } from "@/lib/server/reviewPacks";
import { livePing } from "@/lib/server/duels";
import { apiUser, json } from "@/lib/server/session";
import { studyDate } from "@/lib/setup";

type Event = { kind: "step" | "answer"; correct?: boolean; ms: number };

/** 팩 공부 기록: { packId, events } — 걸음(개념 읽기 등)과 푼 문제를 시간과 함께 남겨 연속·기록·친구 화면이 센다. */
export async function POST(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const b = (await request.json().catch(() => ({}))) as { packId?: unknown; events?: unknown };
  if (typeof b.packId !== "string" || !(getPack(b.packId) || PROJECT_ID.test(b.packId) || REVIEW_ID.test(b.packId)) || !Array.isArray(b.events)) return json({ ok: false, reason: "invalid" }, 400);
  const day = studyDate(new Date());
  const rows = (b.events as Event[])
    .filter((e) => e && (e.kind === "step" || e.kind === "answer") && Number.isFinite(e.ms))
    .slice(0, 200)
    .map((e) => ({ pack_id: b.packId as string, study_date: day, kind: e.kind, correct: e.kind === "answer" ? !!e.correct : null, ms: Math.max(0, Math.min(600_000, Math.round(e.ms))) }));
  if (!rows.length) return json({ ok: true });
  const { error } = await me.supabase.from("pack_activity").insert(rows);
  // 팩으로 공부하는 것도 친구들에게 "지금 공부 중 🔥" (0024 전이면 조용히 넘어감)
  const subject = getPack(b.packId)?.subject;
  if (subject) await livePing(me, subject).catch(() => {});
  return json(error ? { ok: false, reason: error.code === "42P01" ? "setup" : "failed" } : { ok: true });
}
