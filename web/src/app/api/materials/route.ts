import { KIND_META, MATERIAL_KINDS, MAX_PDF_BYTES, MAX_PDF_PARTS, MAX_PHOTOS, type MaterialKind } from "@/lib/materials";
import { SUBJECTS } from "@/lib/setup";
import { apiUser, json } from "@/lib/server/session";

const SUBJECT_IDS: string[] = SUBJECTS.map((s) => s.id);

/** Create a material row before the browser uploads its files to Storage. */
export async function POST(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);

  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const bad = (why: string) => json({ ok: false, reason: why }, 400);

  const kind = b.kind as MaterialKind;
  if (!MATERIAL_KINDS.includes(kind)) return bad("kind");
  const meta = KIND_META[kind];

  const subject = b.subject === null || b.subject === undefined ? null : String(b.subject);
  if (subject !== null && !SUBJECT_IDS.includes(subject)) return bad("subject");
  if (meta.needsSubject && subject === null) return bad("subject");

  const title = typeof b.title === "string" ? b.title.trim().slice(0, 60) : "";
  if (!title) return bad("title");

  const mime = b.mime;
  if (mime !== "application/pdf" && mime !== "image/jpeg") return bad("mime");
  if (mime === "application/pdf" && meta.accepts === "photos") return bad("mime");
  if (mime === "image/jpeg" && meta.accepts === "pdf") return bad("mime");

  const fileCount = Number(b.fileCount);
  const bytes = Number(b.bytes);
  if (!Number.isInteger(fileCount) || fileCount < 1 || fileCount > (mime === "application/pdf" ? MAX_PDF_PARTS : MAX_PHOTOS)) return bad("count");
  // a big PDF comes as parts of at most 50MB each
  if (!Number.isFinite(bytes) || bytes <= 0 || bytes > MAX_PDF_BYTES * (mime === "application/pdf" ? fileCount : 1)) return bad("bytes");

  let rangeFrom: number | null = null;
  let rangeTo: number | null = null;
  if (mime === "application/pdf" && b.rangeFrom != null && b.rangeTo != null) {
    rangeFrom = Number(b.rangeFrom);
    rangeTo = Number(b.rangeTo);
    if (!Number.isInteger(rangeFrom) || !Number.isInteger(rangeTo) || rangeFrom < 1 || rangeTo < rangeFrom || rangeTo > 1000) return bad("range");
  }
  // parts are always pre-cut pages of a range
  if (mime === "application/pdf" && fileCount > 1 && rangeFrom === null) return bad("range");

  let groupId: string | null = null;
  if (meta.shared) {
    const { data, error } = await me.supabase.rpc("ensure_my_group");
    if (error || !data) return json({ ok: false, reason: "group" });
    groupId = data as string;
  }

  const { data, error } = await me.supabase
    .from("materials")
    .insert({
      owner_id: me.userId,
      group_id: groupId,
      kind,
      subject,
      title,
      mime,
      file_count: fileCount,
      bytes,
      range_from: rangeFrom,
      range_to: rangeTo,
      total: mime === "image/jpeg" ? fileCount : rangeFrom && rangeTo ? rangeTo - rangeFrom + 1 : 0,
    })
    .select("id")
    .single();
  // 23514 = a database check (size/count/range) said no
  if (error || !data) return json({ ok: false, reason: error?.code === "23514" ? (/bytes/.test(error.message) ? "bytes" : /file_count/.test(error.message) ? "count" : "range") : "failed" });
  return json({ ok: true, id: data.id, ownerId: me.userId });
}
