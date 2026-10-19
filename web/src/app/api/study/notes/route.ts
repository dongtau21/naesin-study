import { addNote, deleteNote, listNotes } from "@/lib/server/packNotes";
import { getPack } from "@/lib/server/packs";
import { apiUser, json } from "@/lib/server/session";

export const maxDuration = 90;

/** 내 자료 of one unit. */
export async function GET(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const pack = new URL(request.url).searchParams.get("pack") ?? "";
  if (!getPack(pack)) return json({ ok: false, reason: "invalid" }, 400);
  return json({ ok: true, notes: await listNotes(me, pack) });
}

/** Add a note (text and/or one photo as base64 JPEG) onto a unit. */
export async function POST(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const b = (await request.json().catch(() => ({}))) as { packId?: unknown; text?: unknown; image?: unknown };
  if (typeof b.packId !== "string") return json({ ok: false, reason: "invalid" }, 400);
  const res = await addNote(me, b.packId, { text: typeof b.text === "string" ? b.text : undefined, imageBase64: typeof b.image === "string" ? b.image : undefined });
  return json(res);
}

export async function DELETE(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!/^[0-9a-f-]{36}$/.test(id)) return json({ ok: false, reason: "invalid" }, 400);
  return json({ ok: await deleteNote(me, id) });
}
