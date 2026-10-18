import { dueCards } from "@/lib/server/cards";
import { apiUser, json } from "@/lib/server/session";

/** Cards due for review today. */
export async function GET() {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  return json({ ok: true, ...(await dueCards(me)) });
}
