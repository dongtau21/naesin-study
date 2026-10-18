import { generateNext } from "@/lib/server/generator";
import { apiUser, json } from "@/lib/server/session";

export const maxDuration = 120;

/** Make questions for the next few concepts; the screen calls this repeatedly while open. */
export async function POST() {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  return json(await generateNext(me));
}
