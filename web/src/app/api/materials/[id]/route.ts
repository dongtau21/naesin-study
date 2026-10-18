import { apiUser, json } from "@/lib/server/session";

/** Delete one of my materials: files first, then the row (concepts etc. go with it). */
export async function DELETE(_request: Request, ctx: RouteContext<"/api/materials/[id]">) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const { id } = await ctx.params;

  const { data: m } = await me.supabase.from("materials").select("id, owner_id").eq("id", id).eq("owner_id", me.userId).maybeSingle();
  if (!m) return json({ ok: false, reason: "notfound" }, 404);

  const folder = `u/${m.owner_id}/${m.id}`;
  const { data: files } = await me.supabase.storage.from("materials").list(folder, { limit: 100 });
  if (files?.length) {
    const { error } = await me.supabase.storage.from("materials").remove(files.map((f) => `${folder}/${f.name}`));
    if (error) return json({ ok: false, reason: "storage" });
  }
  const { data, error } = await me.supabase.from("materials").delete().eq("id", m.id).select("id");
  return json({ ok: !error && data?.length === 1 });
}
