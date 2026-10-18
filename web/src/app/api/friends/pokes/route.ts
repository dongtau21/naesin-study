import { myNewPokes } from "@/lib/server/friends";
import { apiUser, json } from "@/lib/server/session";

/** Who poked me (unseen ones; reading them marks them seen). */
export async function GET() {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  return json({ ok: true, from: await myNewPokes(me) });
}
