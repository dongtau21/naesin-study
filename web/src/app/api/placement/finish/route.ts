import { finishPlacement, type PlacementSent } from "@/lib/server/placement";
import { apiUser, json } from "@/lib/server/session";

/** 내 실력 확인 finished (or quit part way): save what was answered. */
export async function POST(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const body = (await request.json().catch(() => ({}))) as { attempts?: unknown; complete?: unknown };
  if (!Array.isArray(body.attempts)) return json({ ok: false, reason: "invalid" }, 400);
  return json(await finishPlacement(me, body.attempts as PlacementSent[], body.complete === true));
}
