import { apiUser, json } from "@/lib/server/session";

/** One material (mine or my group's) with what AI found in it. */
export async function GET(_request: Request, ctx: RouteContext<"/api/materials/[id]">) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const { id } = await ctx.params;
  const { data: m } = await me.supabase
    .from("materials")
    .select("id, owner_id, kind, subject, title, mime, file_count, status, progress, total, range_from, range_to, created_at")
    .eq("id", id)
    .maybeSingle();
  if (!m) return json({ ok: false, reason: "notfound" }, 404);
  const [concepts, issues, trend] = await Promise.all([
    me.supabase.from("concepts").select("name, summary, evidence, page, photo").eq("material_id", id).order("page").order("photo").limit(200),
    me.supabase.from("material_issues").select("item, reason").eq("material_id", id).order("item"),
    me.supabase.from("exam_trends").select("data").eq("material_id", id).maybeSingle(),
  ]);
  return json({
    ok: true,
    material: { ...m, mine: m.owner_id === me.userId },
    concepts: concepts.data ?? [],
    issues: issues.data ?? [],
    trend: trend.data?.data ?? null,
  });
}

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
