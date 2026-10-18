import { apiUser, json } from "@/lib/server/session";

/** Turn sharing my Gemini key for group work on or off. */
export async function POST(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const body = (await request.json().catch(() => ({}))) as { share?: unknown };
  if (typeof body.share !== "boolean") return json({ ok: false, reason: "invalid" }, 400);
  const { data, error } = await me.supabase.from("ai_keys").update({ shared: body.share }).eq("user_id", me.userId).select("user_id");
  if (error || data?.length !== 1) return json({ ok: false, reason: data?.length === 0 ? "nokey" : "failed" });
  return json({ ok: true });
}
