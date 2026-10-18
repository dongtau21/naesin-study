import { previewPlans } from "@/lib/server/today";
import { apiUser, json } from "@/lib/server/session";

/** What today would look like at each lever position. */
export async function GET() {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  return json({ ok: true, plans: await previewPlans(me) });
}
