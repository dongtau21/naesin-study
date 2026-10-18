import type { SupabaseClient } from "@supabase/supabase-js";
import { SUBJECTS } from "@/lib/setup";
import { cleanConcepts, groundedIn, mergeTrend, nextChunk, PDF_SCHEMA, PHOTO_SCHEMA, READING_SYSTEM, readingPrompt, type Concept, type Trend } from "@/lib/reading";
import { storagePath } from "@/lib/materials";
import { loadGroupKeys, loadMyKey } from "./aiKey";
import { generateJson, MODEL_MAIN, type AiFailure, type MediaPart } from "./gemini";
import { chunkPath, PAGES_PER_CHUNK, pagesBlock, pageTexts, pdfPageCount, splitRange, textRich } from "./pdf";
import { poolJson } from "./pool";
import { overlaps } from "@/lib/pageRanges";
import { examPageRanges } from "./ranges";

// Longer than the route's maxDuration (120s): a claim never expires while its owner is still working.
const CLAIM_MS = 150_000;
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
  page_count: number | null;
  chunk_count: number;
};

export type ReadResult =
  | { ok: true; status: string; progress: number; total: number; busy?: boolean; issues: { item: number; reason: string }[] }
  | { ok: false; reason: AiFailure | "nokey" | "notfound" | "storage" | "pdf" | "range" };

type Me = { supabase: SupabaseClient; userId: string };

/** Read one chunk of the caller's own material. Two devices at once: only the claim holder works. */
export async function readNextChunk(me: Me, materialId: string): Promise<ReadResult> {
  const { supabase } = me;
  const { data: m } = await supabase.from("materials").select("*").eq("id", materialId).eq("owner_id", me.userId).maybeSingle<Material>();
  if (!m) return { ok: false, reason: "notfound" };
  if (m.status === "done" || m.status === "uploading") return finish(me, m);

  const claimedAt = new Date().toISOString();
  const staleBefore = new Date(Date.now() - CLAIM_MS).toISOString();
  const { data: claimed } = await supabase
    .from("materials")
    .update({ claimed_at: claimedAt, status: "reading" })
    .eq("id", m.id)
    .or(`claimed_at.is.null,claimed_at.lt.${staleBefore}`)
    .select("id");
  if (!claimed?.length) return { ok: true, status: "reading", progress: m.progress, total: m.total, busy: true, issues: [] };

  try {
    const key = await loadMyKey(supabase, me.userId);
    if (!key) return { ok: false, reason: "nokey" };
    if (m.mime !== "application/pdf") return await readPhotoChunk(me, m, key);
    if (m.chunk_count === 0) return await preparePdf(me, m);
    return await readPdfChunk(me, m, key);
  } finally {
    // Release only our own claim (a later caller may hold a newer one).
    await supabase.from("materials").update({ claimed_at: null }).eq("id", m.id).eq("claimed_at", claimedAt);
  }
}

/** First call for a PDF: cut the exam range into 10-page pieces and store them next to the original. */
async function preparePdf(me: Me, m: Material): Promise<ReadResult> {
  const fail = async (reason: "pdf" | "range") => {
    await me.supabase.from("materials").update({ status: "failed" }).eq("id", m.id);
    return { ok: false as const, reason };
  };
  // The phone may have cut the PDF already (lib/pdfParts): the files then hold exactly the range's pages,
  // in order, one or more parts. Otherwise file 1 is the whole book and the range is cut here.
  const chunks: Uint8Array[] = [];
  let pageCount = 0;
  let from = 1;
  let to = 0;
  const range = m.range_from !== null && m.range_to !== null ? m.range_to - m.range_from + 1 : 0;
  let cutPages = 0;
  for (let i = 1; i <= Math.max(1, m.file_count); i++) {
    const { data, error } = await me.supabase.storage.from(BUCKET).download(storagePath(m.owner_id, m.id, i, "pdf"));
    if (error || !data) return { ok: false, reason: "storage" };
    const bytes = new Uint8Array(await data.arrayBuffer());
    const count = await pdfPageCount(bytes);
    if (count === null) return fail("pdf");
    const preCut = m.file_count > 1 || (range > 0 && count === range && count < m.range_to!);
    if (!preCut) {
      // the original book: cut the range out here
      const split = await splitRange(bytes, m.range_from, m.range_to);
      if (!split.ok) return fail(split.reason);
      chunks.push(...split.chunks);
      ({ pageCount, from, to } = split);
      break;
    }
    const whole = await splitRange(bytes, null, null);
    if (!whole.ok) return fail(whole.reason);
    chunks.push(...whole.chunks);
    cutPages += count;
    // parts must add up to exactly the range they were cut from
    if (i === m.file_count) {
      if (cutPages !== range) return fail("pdf");
      from = m.range_from!;
      to = m.range_to!;
      pageCount = to;
    }
  }
  for (let k = 0; k < chunks.length; k++) {
    const { error: up } = await me.supabase.storage
      .from(BUCKET)
      .upload(chunkPath(m.owner_id, m.id, k + 1), chunks[k], { contentType: "application/pdf", upsert: true });
    if (up) return { ok: false, reason: "storage" };
  }
  const patch = {
    page_count: pageCount,
    chunk_count: chunks.length,
    range_from: from,
    range_to: to,
    total: to - from + 1,
    progress: 0,
  };
  await me.supabase.from("materials").update(patch).eq("id", m.id);
  return finish(me, { ...m, ...patch, status: "reading" });
}

async function readPdfChunk(me: Me, m: Material, key: string): Promise<ReadResult> {
  const chunk = nextChunk(m);
  if (!chunk) return markDone(me, m);
  // pages outside my exam range ("24~40쪽, 52~60쪽"): skip them without asking any AI
  const ranges = m.subject ? ((await examPageRanges(me))[m.subject] ?? []) : [];
  if (!overlaps(chunk.from, chunk.to, ranges)) return commitChunk(me, m, chunk.to - chunk.from + 1, [], [], []);
  const k = Math.floor(m.progress / PAGES_PER_CHUNK) + 1;
  const { data, error } = await me.supabase.storage.from(BUCKET).download(chunkPath(m.owner_id, m.id, k));
  if (error || !data) return { ok: false, reason: "storage" };
  const bytes = new Uint8Array(await data.arrayBuffer());
  type Read = { unreadable_pages?: number[]; concepts?: unknown; questions?: unknown };

  // Digital textbooks carry their text: the shared free AIs read that, and Gemini's limit is kept for scans/photos.
  const texts = await pageTexts(bytes);
  if (texts && textRich(texts)) {
    const pooled = await poolJson<Read>({
      kind: "material",
      system: READING_SYSTEM,
      prompt:
        `아래는 PDF ${chunk.from}~${chunk.to}쪽에서 뽑은 글이에요. [N쪽] 표시가 원본 쪽 번호예요. 그림·표는 빠져 있어요. ` +
        `표 조각·그림 설명·쪽 머리글·학습 목표·탐구 활동 지시문은 개념으로 만들지 마. 요약은 원문 표현을 최대한 그대로 써.\n` +
        readingPrompt(m.kind, subjectName(m.subject), "page", chunk.from, chunk.to) +
        `\n\n${pagesBlock(texts, chunk.from)}`,
      schema: PDF_SCHEMA,
      timeoutMs: 25_000,
      budgetMs: 30_000, // leaves Gemini its time inside the 120s request if every model is busy
    });
    const all = pooled ? cleanConcepts(pooled.data.concepts, { kind: "page", ...chunk }) : [];
    const pagesText = texts.join("\n");
    const grounded = all.filter((c) => groundedIn(c, pagesText));
    const concepts = pooled ? await crossCheck(grounded, pagesBlock(texts, chunk.from), pooled.by) : [];
    // nothing usable (every model busy, or it found nothing): Gemini looks at the pages
    // (the checker rejecting everything is a verdict too: no second, slower read that could outrun the request)
    if (pooled && grounded.length) return commitChunk(me, m, chunk.to - chunk.from + 1, concepts, pooled.data.questions, []);
  }

  const res = await generateJson<Read>({
    key,
    model: MODEL_MAIN,
    thinking: "low",
    moreKeys: await loadGroupKeys(me.supabase),
    system: READING_SYSTEM,
    prompt: `이 PDF는 원본의 ${chunk.from}~${chunk.to}쪽이에요 (첫 쪽이 ${chunk.from}쪽). 쪽 번호는 원본 기준으로 적어.\n` +
      readingPrompt(m.kind, subjectName(m.subject), "page", chunk.from, chunk.to),
    schema: PDF_SCHEMA,
    parts: [{ inline: { mime: "application/pdf", base64: Buffer.from(bytes).toString("base64") } }],
  });
  if (!res.ok) return failChunk(me, m, res.reason);

  const issues = (res.data.unreadable_pages ?? [])
    .filter((p) => Number.isInteger(p) && p >= chunk.from && p <= chunk.to)
    .map((p) => ({ material_id: m.id, item: p, reason: "읽을 수 없는 쪽이에요" }));
  // pages with real text: whatever Gemini found must be in it too
  const found = cleanConcepts(res.data.concepts, { kind: "page", ...chunk });
  const checked = texts && textRich(texts) ? found.filter((c) => groundedIn(c, texts.join("\n"))) : found;
  return commitChunk(me, m, chunk.to - chunk.from + 1, checked, res.data.questions, issues);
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
    thinking: "low",
    moreKeys: await loadGroupKeys(me.supabase),
    system: READING_SYSTEM,
    prompt: readingPrompt(m.kind, subjectName(m.subject), "photo", chunk.from, chunk.to),
    schema: PHOTO_SCHEMA,
    parts,
  });
  if (!res.ok) return failChunk(me, m, res.reason);

  const issues = (res.data.photos ?? [])
    .filter((p) => p && p.readable === false && p.number >= chunk.from && p.number <= chunk.to)
    .map((p) => ({ material_id: m.id, item: p.number, reason: (p.reason || "흐려요").slice(0, 200) }));
  return commitChunk(me, m, chunk.to - chunk.from + 1, cleanConcepts(res.data.concepts, { kind: "photo", ...chunk }), res.data.questions, issues);
}

/**
 * Count the chunk first, only if nobody else already did (progress unchanged); then save what was found.
 * If saving fails, the count is undone so the same chunk is read again next time — never lost, never doubled.
 */
async function commitChunk(
  me: Me,
  m: Material,
  count: number,
  concepts: Concept[],
  questions: unknown,
  issues: { material_id: string; item: number; reason: string }[],
): Promise<ReadResult> {
  const progress = Math.min(m.progress + count, m.total);
  const status = progress >= m.total ? "done" : "reading";
  const { data: moved } = await me.supabase
    .from("materials")
    .update({ progress, status })
    .eq("id", m.id)
    .eq("progress", m.progress)
    .select("id");
  if (!moved?.length) return { ok: true, status: m.status, progress: m.progress, total: m.total, busy: true, issues: [] };

  const errors: unknown[] = [];
  if (concepts.length) {
    const { error } = await me.supabase.from("concepts").insert(concepts.map((c) => ({ ...c, material_id: m.id, subject: m.subject })));
    if (error) errors.push(error);
  }
  if (!errors.length && issues.length) {
    const { error } = await me.supabase.from("material_issues").upsert(issues);
    if (error) errors.push(error);
  }
  if (!errors.length && m.kind === "past_exam") {
    const { data: prev } = await me.supabase.from("exam_trends").select("data").eq("material_id", m.id).maybeSingle<{ data: Trend }>();
    const { error } = await me.supabase.from("exam_trends").upsert({ material_id: m.id, data: mergeTrend(prev?.data ?? null, questions) });
    if (error) errors.push(error);
  }
  if (errors.length) {
    await me.supabase.from("materials").update({ progress: m.progress, status: "reading" }).eq("id", m.id).eq("progress", progress);
    return { ok: false, reason: "failed" };
  }
  return finish(me, { ...m, progress, status });
}

async function markDone(me: Me, m: Material): Promise<ReadResult> {
  await me.supabase.from("materials").update({ status: "done" }).eq("id", m.id);
  return finish(me, { ...m, status: "done" });
}

async function failChunk(me: Me, m: Material, reason: AiFailure): Promise<ReadResult> {
  // Keep progress; the next call resumes from the same chunk.
  await me.supabase.from("materials").update({ status: reason === "failed" ? "reading" : "ready" }).eq("id", m.id);
  return { ok: false, reason };
}

async function finish(me: Me, m: Pick<Material, "id" | "status" | "progress" | "total">): Promise<ReadResult> {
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
    thinking: "low",
    moreKeys: await loadGroupKeys(me.supabase),
    system: READING_SYSTEM,
    prompt: readingPrompt(m.kind, subjectName(m.subject), "photo", item, item),
    schema: PHOTO_SCHEMA,
    parts: [{ inline: { mime: "image/jpeg", base64: Buffer.from(await data.arrayBuffer()).toString("base64") } }],
  });
  if (!res.ok) return { ok: false, reason: res.reason };

  const verdict = (res.data.photos ?? []).find((p) => p?.number === item);
  if (verdict && verdict.readable === false) {
    await supabase.from("material_issues").upsert({ material_id: m.id, item, reason: (verdict.reason || "흐려요").slice(0, 200) });
    return finish(me, m);
  }
  const concepts = cleanConcepts(res.data.concepts, { kind: "photo", from: item, to: item });
  if (concepts.length) {
    const { error: insertError } = await supabase.from("concepts").insert(concepts.map((c) => ({ ...c, material_id: m.id, subject: m.subject })));
    if (insertError) return { ok: false, reason: "failed" };
  }
  await supabase.from("material_issues").delete().eq("material_id", m.id).eq("item", item);
  return finish(me, m);
}

const CHECK_SCHEMA = {
  type: "object",
  properties: { results: { type: "array", items: { type: "object", properties: { n: { type: "integer" }, is_valid: { type: "boolean" } }, required: ["n", "is_valid"] } } },
  required: ["results"],
};

/**
 * 2차 검증 (환각·오개념 방지): a different free AI reads the same pages and judges each concept — is it really
 * in the text, and is the summary true to it (no swapped facts)? Words alone can't catch "명반응은 스트로마에서".
 * If no checker answers, the word-grounded concepts are kept (reading never stalls on the checker).
 */
async function crossCheck(concepts: Concept[], pages: string, maker: string): Promise<Concept[]> {
  if (!concepts.length) return concepts;
  const verdict = await poolJson<{ results?: { n: number; is_valid: boolean }[] }>({
    kind: "material",
    avoid: maker,
    system:
      "너는 교과서 내용 검수자야. 각 개념이 아래 원문에 실제로 있고, 요약이 원문과 사실이 같은지만 판정해. " +
      "원문에 없거나, 요약에 원문과 다른 사실(장소·주체·원인·결과 뒤바뀜, 숫자 틀림)이 있으면 is_valid=false. 표현이 달라도 뜻이 같으면 true.",
    prompt: `원문:\n${pages}\n\n개념:\n${concepts.map((c, i) => `${i + 1}. ${c.name} — ${c.summary}`).join("\n")}`,
    schema: CHECK_SCHEMA,
    timeoutMs: 20_000,
    budgetMs: 25_000,
  });
  if (!verdict?.data.results) return concepts;
  const bad = new Set(verdict.data.results.filter((r) => r.is_valid === false).map((r) => Number(r.n)));
  return concepts.filter((_, i) => !bad.has(i + 1));
}
