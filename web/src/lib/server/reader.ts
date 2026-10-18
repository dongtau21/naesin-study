import type { SupabaseClient } from "@supabase/supabase-js";
import { SUBJECTS } from "@/lib/setup";
import {
  cleanConcepts,
  mergeTrend,
  nextChunk,
  pageCountGuess,
  PDF_SCHEMA,
  PHOTO_SCHEMA,
  READING_SYSTEM,
  readingPrompt,
  type Trend,
} from "@/lib/reading";
import { storagePath } from "@/lib/materials";
import { loadMyKey } from "./aiKey";
import { generateJson, MODEL_MAIN, uploadFile, type AiFailure, type MediaPart } from "./gemini";

const CLAIM_MS = 30_000;
const BUCKET = "materials";

export type Material = {
  id: string;
  owner_id: string;
  kind: string;
  subject: string | null;
  title: string;
  mime: string;
  file_count: number;
  range_from: number | null;
  range_to: number | null;
  status: string;
  progress: number;
  total: number;
  gemini_file_uri: string | null;
  gemini_file_expires_at: string | null;
};

export type ReadResult =
  | { ok: true; status: string; progress: number; total: number; busy?: boolean; issues: { item: number; reason: string }[] }
  | { ok: false; reason: AiFailure | "nokey" | "notfound" | "storage" };

type Me = { supabase: SupabaseClient; userId: string };

/** Read one chunk of the caller's own material. Safe to call from two devices at once (30s claim). */
export async function readNextChunk(me: Me, materialId: string): Promise<ReadResult> {
  const { supabase } = me;
  const { data: m } = await supabase.from("materials").select("*").eq("id", materialId).eq("owner_id", me.userId).maybeSingle<Material>();
  if (!m) return { ok: false, reason: "notfound" };
  if (m.status === "done" || m.status === "uploading") return finish(me, m);

  // Claim: only one caller works on a material at a time.
  const staleBefore = new Date(Date.now() - CLAIM_MS).toISOString();
  const { data: claimed } = await supabase
    .from("materials")
    .update({ claimed_at: new Date().toISOString(), status: "reading" })
    .eq("id", m.id)
    .or(`claimed_at.is.null,claimed_at.lt.${staleBefore}`)
    .select("id");
  if (!claimed?.length) return { ok: true, status: "reading", progress: m.progress, total: m.total, busy: true, issues: [] };

  try {
    const key = await loadMyKey(supabase, me.userId);
    if (!key) return { ok: false, reason: "nokey" };
    return m.mime === "application/pdf" ? await readPdfChunk(me, m, key) : await readPhotoChunk(me, m, key);
  } finally {
    await supabase.from("materials").update({ claimed_at: null }).eq("id", m.id);
  }
}

async function readPhotoChunk(me: Me, m: Material, key: string): Promise<ReadResult> {
  const chunk = nextChunk(m);
  if (!chunk) return markDone(me, m);

  const parts: MediaPart[] = [];
  for (let n = chunk.from; n <= chunk.to; n++) {
    const { data, error } = await me.supabase.storage.from(BUCKET).download(storagePath(m.owner_id, m.id, n, "jpg"));
    if (error || !data) return { ok: false, reason: "storage" };
    parts.push({ inline: { mime: "image/jpeg", base64: Buffer.from(await data.arrayBuffer()).toString("base64") } });
  }

  const res = await generateJson<{ photos?: { number: number; readable: boolean; reason?: string }[]; concepts?: unknown; questions?: unknown }>({
    key,
    model: MODEL_MAIN,
    system: READING_SYSTEM,
    prompt: readingPrompt(m.kind, subjectName(m.subject), "photo", chunk.from, chunk.to),
    schema: PHOTO_SCHEMA,
    parts,
  });
  if (!res.ok) return failChunk(me, m, res.reason);

  const issues = (res.data.photos ?? [])
    .filter((p) => p && p.readable === false && p.number >= chunk.from && p.number <= chunk.to)
    .map((p) => ({ material_id: m.id, item: p.number, reason: (p.reason || "흐려요").slice(0, 200) }));
  if (issues.length) await me.supabase.from("material_issues").upsert(issues);

  await saveChunk(me, m, cleanConcepts(res.data.concepts, { kind: "photo", ...chunk }), res.data.questions);
  return advance(me, m, chunk.to - chunk.from + 1);
}

async function readPdfChunk(me: Me, m: Material, key: string): Promise<ReadResult> {
  let uri = m.gemini_file_uri;
  const expired = !m.gemini_file_expires_at || Date.parse(m.gemini_file_expires_at) - Date.now() < 10 * 60_000;
  if (!uri || expired) {
    const { data, error } = await me.supabase.storage.from(BUCKET).download(storagePath(m.owner_id, m.id, 1, "pdf"));
    if (error || !data) return { ok: false, reason: "storage" };
    const bytes = new Uint8Array(await data.arrayBuffer());
    const up = await uploadFile(key, bytes, "application/pdf", m.title);
    if (!up.ok) return failChunk(me, m, up.reason);
    uri = up.uri;
    const expiresAt = up.expiresAt ?? new Date(Date.now() + 47 * 3600_000).toISOString();
    const patch: Partial<Material> = { gemini_file_uri: uri, gemini_file_expires_at: expiresAt };
    if (m.total === 0) {
      const pages = m.range_from && m.range_to ? m.range_to - m.range_from + 1 : pageCountGuess(bytes);
      if (pages > 0) patch.total = pages;
    }
    await me.supabase.from("materials").update(patch).eq("id", m.id);
    Object.assign(m, patch);
  }

  // Unknown page count (unusual PDF): read 10 pages and let Gemini tell us the count.
  const chunk = nextChunk(m.total > 0 ? m : { ...m, total: Number.MAX_SAFE_INTEGER });
  if (!chunk) return markDone(me, m);

  const res = await generateJson<{ page_count?: number; unreadable_pages?: number[]; concepts?: unknown; questions?: unknown }>({
    key,
    model: MODEL_MAIN,
    system: READING_SYSTEM,
    prompt: readingPrompt(m.kind, subjectName(m.subject), "page", chunk.from, chunk.to),
    schema: PDF_SCHEMA,
    parts: [{ file: { mime: "application/pdf", uri: uri! } }],
  });
  if (!res.ok) return failChunk(me, m, res.reason);

  if (m.total === 0 && typeof res.data.page_count === "number" && res.data.page_count > 0) {
    const last = m.range_to ?? res.data.page_count;
    m.total = Math.max(1, last - (m.range_from ?? 1) + 1);
    await me.supabase.from("materials").update({ total: m.total }).eq("id", m.id);
  }

  const unreadable = (res.data.unreadable_pages ?? []).filter((p) => p >= chunk.from && p <= chunk.to);
  if (unreadable.length) {
    await me.supabase.from("material_issues").upsert(unreadable.map((p) => ({ material_id: m.id, item: p, reason: "읽을 수 없는 쪽이에요" })));
  }

  await saveChunk(me, m, cleanConcepts(res.data.concepts, { kind: "page", ...chunk }), res.data.questions);
  return advance(me, m, chunk.to - chunk.from + 1);
}

async function saveChunk(me: Me, m: Material, concepts: ReturnType<typeof cleanConcepts>, questions: unknown) {
  if (concepts.length) {
    await me.supabase.from("concepts").insert(concepts.map((c) => ({ ...c, material_id: m.id, subject: m.subject })));
  }
  if (m.kind === "past_exam") {
    const { data: prev } = await me.supabase.from("exam_trends").select("data").eq("material_id", m.id).maybeSingle<{ data: Trend }>();
    await me.supabase.from("exam_trends").upsert({ material_id: m.id, data: mergeTrend(prev?.data ?? null, questions) });
  }
}

async function advance(me: Me, m: Material, count: number): Promise<ReadResult> {
  const progress = Math.min(m.progress + count, m.total || m.progress + count);
  const status = m.total > 0 && progress >= m.total ? "done" : "reading";
  await me.supabase.from("materials").update({ progress, status }).eq("id", m.id);
  return finish(me, { ...m, progress, status });
}

async function markDone(me: Me, m: Material): Promise<ReadResult> {
  await me.supabase.from("materials").update({ status: "done" }).eq("id", m.id);
  return finish(me, { ...m, status: "done" });
}

async function failChunk(me: Me, m: Material, reason: AiFailure): Promise<ReadResult> {
  // Quota or a bad key: stop here, keep progress; the next call resumes from the same chunk.
  await me.supabase.from("materials").update({ status: reason === "failed" ? "reading" : "ready" }).eq("id", m.id);
  return { ok: false, reason };
}

async function finish(me: Me, m: Material): Promise<ReadResult> {
  const { data: issues } = await me.supabase.from("material_issues").select("item, reason").eq("material_id", m.id).order("item");
  return { ok: true, status: m.status, progress: m.progress, total: m.total, issues: issues ?? [] };
}

function subjectName(id: string | null) {
  return SUBJECTS.find((s) => s.id === id)?.name ?? null;
}

/** Re-read one retaken photo (the browser already replaced n.jpg). Clears its issue when readable. */
export async function rereadPhoto(me: Me, materialId: string, item: number): Promise<ReadResult> {
  const { supabase } = me;
  const { data: m } = await supabase.from("materials").select("*").eq("id", materialId).eq("owner_id", me.userId).maybeSingle<Material>();
  if (!m || m.mime !== "image/jpeg" || item < 1 || item > m.file_count) return { ok: false, reason: "notfound" };
  const key = await loadMyKey(supabase, me.userId);
  if (!key) return { ok: false, reason: "nokey" };

  const { data, error } = await supabase.storage.from(BUCKET).download(storagePath(m.owner_id, m.id, item, "jpg"));
  if (error || !data) return { ok: false, reason: "storage" };
  const res = await generateJson<{ photos?: { number: number; readable: boolean; reason?: string }[]; concepts?: unknown; questions?: unknown }>({
    key,
    model: MODEL_MAIN,
    system: READING_SYSTEM,
    prompt: readingPrompt(m.kind, subjectName(m.subject), "photo", item, item),
    schema: PHOTO_SCHEMA,
    parts: [{ inline: { mime: "image/jpeg", base64: Buffer.from(await data.arrayBuffer()).toString("base64") } }],
  });
  if (!res.ok) return { ok: false, reason: res.reason };

  const verdict = (res.data.photos ?? []).find((p) => p?.number === item);
  if (verdict && verdict.readable === false) {
    await supabase.from("material_issues").upsert({ material_id: m.id, item, reason: (verdict.reason || "흐려요").slice(0, 200) });
  } else {
    await supabase.from("material_issues").delete().eq("material_id", m.id).eq("item", item);
    await saveChunk(me, m, cleanConcepts(res.data.concepts, { kind: "photo", from: item, to: item }), res.data.questions);
  }
  return finish(me, m);
}
