import { listChanges } from "@/lib/server/changes";
import { apiUser, json } from "@/lib/server/session";
import { studyDate } from "@/lib/setup";

/** 오늘 AI가 바꾼 것 (채팅 위 "오늘 AI가 바꾼 것 n개"). SQL 0025 전이면 changes: null. */
export async function GET() {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  return json({ ok: true, changes: await listChanges(me, studyDate(new Date())) });
}
