import { deleteProject } from "@/lib/server/projects";
import { apiUser, json } from "@/lib/server/session";

/** 내 돌다리 지우기 (홈 카드의 ✕). */
export async function DELETE(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const id = new URL(request.url).searchParams.get("id") ?? "";
  return json({ ok: await deleteProject(me, id) });
}
