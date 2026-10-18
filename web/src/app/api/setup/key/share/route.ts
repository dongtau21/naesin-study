import { apiUser, json } from "@/lib/server/session";

/** Turn sharing my Gemini key for group work on or off. */
export async function POST(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const body = (await request.json().catch(() => ({}))) as { share?: unknown };
  if (typeof body.share !== "boolean") return json({ ok: false, reason: "invalid" }, 400);
  const { data, error } = await me.supabase.from("ai_keys").update({ shared: body.share }).eq("user_id", me.userId).select("user_id");
  // 42703: migration 0015 (the "shared" column) hasn't run yet
  if (error) return json({ ok: false, reason: error.code === "42703" ? "setup" : "failed" });
  if (data?.length !== 1) return json({ ok: false, reason: "nokey" });
  return json({ ok: true });
}
