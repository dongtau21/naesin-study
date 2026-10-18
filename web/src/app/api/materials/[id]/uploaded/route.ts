import { apiUser, json } from "@/lib/server/session";

/** The browser finished uploading: check the files really are there, then allow reading. */
export async function POST(_request: Request, ctx: RouteContext<"/api/materials/[id]/uploaded">) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const { id } = await ctx.params;

  const { data: m } = await me.supabase
    .from("materials")
    .select("id, owner_id, file_count, status")
    .eq("id", id)
    .eq("owner_id", me.userId)
    .maybeSingle();
  if (!m) return json({ ok: false, reason: "notfound" }, 404);

  const { data: files, error } = await me.supabase.storage.from("materials").list(`u/${m.owner_id}/${m.id}`, { limit: 100 });
  if (error || (files?.length ?? 0) < m.file_count) return json({ ok: false, reason: "missing" });

  if (m.status === "uploading") {
    await me.supabase.from("materials").update({ status: "ready" }).eq("id", m.id);
  }
  return json({ ok: true });
}
