import { encryptSecret } from "@/lib/server/crypto";
import { verifyKey } from "@/lib/server/gemini";
import { apiUser, json } from "@/lib/server/session";

/** Save the person's own Gemini key: verify with Google first, then store only the encrypted form. */
export async function POST(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);

  const body = (await request.json().catch(() => ({}))) as { key?: unknown; share?: unknown };
  // Keys never contain spaces; pasted ones often pick up newlines in the middle.
  const key = typeof body.key === "string" ? body.key.replace(/\s+/g, "") : "";
  if (!key) return json({ ok: false, reason: "empty" }, 400);
  if (key.length > 200 || !/^[\x21-\x7e]+$/.test(key)) return json({ ok: false, reason: "invalid" });

  const secret = process.env.AI_KEY_SECRET;
  if (!secret) return json({ ok: false, reason: "config" }, 500);

  const check = await verifyKey(key);
  if (check !== "ok") return json({ ok: false, reason: check });

  let sealed;
  try {
    sealed = encryptSecret(key, secret);
  } catch {
    return json({ ok: false, reason: "config" }, 500);
  }

  const last4 = key.slice(-4);
  const row = { user_id: me.userId, ...sealed, last4, verified_at: new Date().toISOString() };
  let { data, error } = await me.supabase.from("ai_keys").upsert({ ...row, shared: body.share === true }).select("user_id");
  // before migration 0015 there is no "shared" column: save the key anyway
  if (error && /shared/.test(error.message)) ({ data, error } = await me.supabase.from("ai_keys").upsert(row).select("user_id"));
  if (error || data?.length !== 1) return json({ ok: false, reason: "failed" });

  return json({ ok: true, last4 });
}
