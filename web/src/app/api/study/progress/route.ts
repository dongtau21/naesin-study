import { listProgress, saveProgress } from "@/lib/server/packProgress";
import { getPack } from "@/lib/server/packs";
import { PROJECT_ID } from "@/lib/server/projects";
import { REVIEW_ID } from "@/lib/server/reviewPacks";
import { apiUser, json } from "@/lib/server/session";

/** 내 진도 in every pack (the device merges it with its own copy, newest wins). */
export async function GET() {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  return json({ ok: true, progress: await listProgress(me) });
}

/** Save one pack's progress. */
export async function PUT(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const b = (await request.json().catch(() => ({}))) as { packId?: unknown; data?: unknown };
  if (typeof b.packId !== "string" || !(getPack(b.packId) || PROJECT_ID.test(b.packId) || REVIEW_ID.test(b.packId)) || !b.data || typeof b.data !== "object" || Array.isArray(b.data)) return json({ ok: false, reason: "invalid" }, 400);
  if (JSON.stringify(b.data).length > 60000) return json({ ok: false, reason: "invalid" }, 400);
  const res = await saveProgress(me, b.packId, b.data);
  return json({ ok: res === "ok", reason: res === "ok" ? undefined : res });
}
