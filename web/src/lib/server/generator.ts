import type { SupabaseClient } from "@supabase/supabase-js";
import { storagePath } from "@/lib/materials";
import {
  agrees,
  CHECK_SCHEMA,
  CHECK_SYSTEM,
  fromGenerated,
  GENERATION_SYSTEM,
  generationPrompt,
  QUESTIONS_SCHEMA,
  validateQuestion,
  type Question,
} from "@/lib/questions";
import { inRanges } from "@/lib/pageRanges";
import { groundedIn } from "@/lib/reading";
import { examPageRanges } from "./ranges";
import { SUBJECTS } from "@/lib/setup";
import { loadGroupKeys, loadMyKey } from "./aiKey";
import { generateJson, MODEL_LITE, MODEL_MAIN, type AiFailure, type MediaPart } from "./gemini";
import { chunkPath, PAGES_PER_CHUNK, pagesBlock, pageTexts, textRich } from "./pdf";
import { poolJson } from "./pool";

type Me = { supabase: SupabaseClient; userId: string };
type ConceptRow = {
  id: string;
  name: string;
  summary: string;
  evidence: string;
  subject: string | null;
  page: number | null;
  photo: number | null;
  material_id: string;
  questions: { count: number }[];
};

export type GenerateResult = { ok: true; made: number; remaining: number; busy?: boolean; names?: string[] } | { ok: false; reason: AiFailure | "nokey" };

/** Concepts of the current exam's subjects that still have no questions (visible to me: mine + my group's). */
export async function conceptsWithoutQuestions(me: Me): Promise<ConceptRow[]> {
  const subjects = await examSubjects(me);
  // Same subject set as the planner (no exam subjects → all four), so we never make questions it won't use.
  const { data } = await me.supabase
    .from("concepts")
    .select("id, name, summary, evidence, subject, page, photo, material_id, questions(count)")
    .in("subject", subjects.length ? subjects : SUBJECTS.map((s) => s.id))
    .order("created_at")
    .limit(500);
  // no questions for pages outside my exam range
  const ranges = await examPageRanges(me);
  const empty = ((data ?? []) as ConceptRow[]).filter((c) => (c.questions?.[0]?.count ?? 0) === 0 && inRanges(c.page, ranges[c.subject ?? ""] ?? []));
  if (empty.length === 0) return empty;
  // Leave out concepts resting after repeated failures.
  const { data: resting } = await me.supabase.rpc("resting_concepts", { ids: empty.map((c) => c.id) });
  const skip = new Set((resting as string[] | null) ?? []);
  return empty.filter((c) => !skip.has(c.id));
}

async function examSubjects(me: Me): Promise<string[]> {
  const { data: exam } = await me.supabase.from("exams").select("id").eq("user_id", me.userId).maybeSingle();
  if (!exam) return [];
  const { data } = await me.supabase.from("exam_subjects").select("subject").eq("exam_id", exam.id);
  return (data ?? []).map((r) => r.subject as string);
}

/** Make questions for the next ≤3 concepts (same material), double-check them, keep only the agreed ones. */
export async function generateNext(me: Me): Promise<GenerateResult> {
  const pending = await conceptsWithoutQuestions(me);
  if (pending.length === 0) return { ok: true, made: 0, remaining: 0 };
  const key = await loadMyKey(me.supabase, me.userId);
  if (!key) return { ok: false, reason: "nokey" };

  // Batches of 3 from one material; skip batches someone is already on (or that just failed) and try the next.
  let ids: string[] = [];
  for (const candidate of candidateBatches(pending).slice(0, MAX_CLAIM_TRIES)) {
    const { data: claimed } = await me.supabase.rpc("claim_concepts", { ids: candidate });
    ids = (claimed as string[] | null) ?? [];
    if (ids.length) break;
  }
  if (ids.length === 0) return { ok: true, made: 0, remaining: pending.length, busy: true };
  const batch = pending.filter((c) => ids.includes(c.id));
  const first = batch[0];

  const { parts, text } = await sourceParts(me, first.material_id, batch);
  const moreKeys = await loadGroupKeys(me.supabase);
  const subjectName = SUBJECTS.find((s) => s.id === first.subject)?.name ?? "알아서 판단";
  type Made = { questions?: Record<string, unknown>[] };

  // Pages with real text: a shared free AI writes the questions from it and a different one checks them.
  // Otherwise (scans, photos, every free AI busy) Gemini looks at the pages as before.
  let made: Made | null = null;
  let maker: string | undefined;
  if (text) {
    const pooled = await poolJson<Made>({
      kind: "material",
      system: GENERATION_SYSTEM,
      prompt: `${generationPrompt(subjectName, batch)}\n\n아래는 교과서 원문이에요. 여기 있는 내용으로만 만들어.\n${text}`,
      schema: QUESTIONS_SCHEMA,
      timeoutMs: 40_000,
      budgetMs: 45_000,
    });
    if (pooled?.data.questions?.length) {
      made = pooled.data;
      maker = pooled.by;
    }
  }
  if (!made) {
    const gen = await generateJson<Made>({
      key,
      model: MODEL_MAIN,
      system: GENERATION_SYSTEM,
      prompt: generationPrompt(subjectName, batch),
      schema: QUESTIONS_SCHEMA,
      parts,
      moreKeys,
    });
    if (!gen.ok) return { ok: false, reason: gen.reason };
    made = gen.data;
  }

  const candidates: { conceptId: string; q: Question }[] = [];
  for (const g of made.questions ?? []) {
    const concept = batch[Number(g.concept_n) - 1] ?? (batch.length === 1 ? batch[0] : null);
    const q = validateQuestion(fromGenerated(g));
    // made from the textbook text: the right answer must be something the text actually says (환각 방지)
    if (q && maker && text && (q.type === "choice" || q.type === "blank") && !groundedIn({ name: String(q.choices[q.answer as number] ?? ""), summary: "" }, text)) continue;
    if (concept && q) candidates.push({ conceptId: concept.id, q });
  }

  // The checker sees the same pages; if it can't run (limit, timeout) nothing is saved, so we can retry later.
  const check = await doubleCheck(key, candidates, maker && text ? { text, maker } : { parts }, moreKeys);
  if (!check.ok) return { ok: false, reason: check.reason };
  const { save, failed } = keepEnough(batch.map((c) => c.id), check.kept);

  if (save.length) {
    const { error } = await me.supabase.from("questions").insert(
      save.map(({ conceptId, q }) => ({
        concept_id: conceptId,
        type: q.type,
        prompt: q.prompt,
        choices: "choices" in q ? q.choices : [],
        answer: q.answer,
        explanation: q.explanation,
        evidence: q.evidence,
        difficulty: q.difficulty,
        verified: true,
      })),
    );
    if (error) return { ok: false, reason: "failed" };
  }
  // Concepts with too few sure questions rest for a while instead of being retried right away.
  if (failed.length) await me.supabase.rpc("mark_concepts_failed", { ids: failed });
  return { ok: true, made: save.length, remaining: Math.max(0, pending.length - batch.length), names: batch.map((c) => c.name) };
}

const MAX_CLAIM_TRIES = 5;
/** A concept is usable only with this many checked (non-essay) questions: one stone needs 5 across 2 concepts. */
export const MIN_SURE_PER_CONCEPT = 4;

/** Per concept: save its questions only if enough of them survived the double check; otherwise it failed. */
export function keepEnough<T extends { conceptId: string; q: { type: string } }>(conceptIds: string[], kept: T[]) {
  const save: T[] = [];
  const failed: string[] = [];
  for (const id of conceptIds) {
    const mine = kept.filter((k) => k.conceptId === id);
    if (mine.filter((k) => k.q.type !== "essay").length >= MIN_SURE_PER_CONCEPT) save.push(...mine);
    else failed.push(id);
  }
  return { save, failed };
}

/** Pending concepts cut into batches of up to 3 that share a material (one source per Gemini call). */
export function candidateBatches(pending: { id: string; material_id: string }[]): string[][] {
  const byMaterial = new Map<string, string[]>();
  for (const c of pending) byMaterial.set(c.material_id, [...(byMaterial.get(c.material_id) ?? []), c.id]);
  const out: string[][] = [];
  for (const ids of byMaterial.values()) for (let i = 0; i < ids.length; i += 3) out.push(ids.slice(i, i + 3));
  return out;
}

/** The second model answers without seeing ours; only questions where both agree survive. */
async function doubleCheck(
  key: string,
  items: { conceptId: string; q: Question }[],
  source: { parts: MediaPart[] } | { text: string; maker: string },
  moreKeys: string[],
): Promise<{ ok: true; kept: { conceptId: string; q: Question }[] } | { ok: false; reason: AiFailure }> {
  const checkable = items.filter((i) => i.q.type !== "essay");
  if (checkable.length === 0) return { ok: true, kept: items };
  const listing = checkable
    .map((i, n) => {
      const opts = "choices" in i.q ? `\n${i.q.choices.map((c, k) => `  ${k}) ${c}`).join("\n")}` : "";
      return `${n + 1}. [${i.q.type}] ${i.q.prompt}${opts}`;
    })
    .join("\n\n");
  type Answers = { answers?: { n: number; answer_index?: number; answer_bool?: boolean }[] };
  let data: Answers | null = null;
  if ("text" in source) {
    const prompt = `교과서 원문:\n${source.text}\n\n문제:\n${listing}`;
    data = (await poolJson<Answers>({ kind: "material", system: CHECK_SYSTEM, prompt, schema: CHECK_SCHEMA, avoid: source.maker, timeoutMs: 30_000, budgetMs: 35_000 }))?.data ?? null;
    if (!data) {
      const res = await generateJson<Answers>({ key, model: MODEL_LITE, system: CHECK_SYSTEM, prompt, schema: CHECK_SCHEMA, moreKeys });
      if (!res.ok) return { ok: false, reason: res.reason };
      data = res.data;
    }
  } else {
    const res = await generateJson<Answers>({ key, model: MODEL_LITE, system: CHECK_SYSTEM, prompt: listing, schema: CHECK_SCHEMA, parts: source.parts, moreKeys });
    if (!res.ok) return { ok: false, reason: res.reason };
    data = res.data;
  }
  const answers = new Map((data.answers ?? []).map((a) => [a.n, a]));
  const agreed = checkable.filter((i, n) => {
    const a = answers.get(n + 1);
    return a !== undefined && agrees(i.q, i.q.type === "ox" ? a.answer_bool : a.answer_index);
  });
  return { ok: true, kept: [...agreed, ...items.filter((i) => i.q.type === "essay")] };
}

/** Ground questions in the real source: the PDF Gemini already holds, or the photos the concepts point to. */
async function sourceParts(me: Me, materialId: string, batch: ConceptRow[]): Promise<{ parts: MediaPart[]; text: string | null }> {
  const { data: m } = await me.supabase
    .from("materials")
    .select("id, owner_id, mime, range_from, chunk_count")
    .eq("id", materialId)
    .maybeSingle();
  if (!m) return { parts: [], text: null };
  if (m.mime === "application/pdf") {
    // Send only the 10-page pieces that hold these concepts' pages (at most 2).
    const first = (m.range_from as number | null) ?? 1;
    const pieces = [
      ...new Set(
        batch
          .map((c) => c.page)
          .filter((p): p is number => typeof p === "number" && p >= first)
          .map((p) => Math.floor((p - first) / PAGES_PER_CHUNK) + 1)
          .filter((k) => k <= (m.chunk_count as number)),
      ),
    ].slice(0, 2);
    const parts: MediaPart[] = [];
    const blocks: string[] = [];
    let rich = pieces.length > 0;
    for (const k of pieces) {
      const { data } = await me.supabase.storage.from("materials").download(chunkPath(m.owner_id, m.id, k));
      if (!data) continue;
      const bytes = new Uint8Array(await data.arrayBuffer());
      parts.push({ inline: { mime: "application/pdf", base64: Buffer.from(bytes).toString("base64") } });
      const texts = await pageTexts(bytes);
      if (texts && textRich(texts)) blocks.push(pagesBlock(texts, first + (k - 1) * PAGES_PER_CHUNK));
      else rich = false;
    }
    return { parts, text: rich && blocks.length ? blocks.join("\n\n") : null };
  }
  const photos = [...new Set(batch.map((c) => c.photo).filter((p): p is number => typeof p === "number"))].slice(0, 3);
  const parts: MediaPart[] = [];
  for (const n of photos) {
    const { data } = await me.supabase.storage.from("materials").download(storagePath(m.owner_id, m.id, n, "jpg"));
    if (data) parts.push({ inline: { mime: "image/jpeg", base64: Buffer.from(await data.arrayBuffer()).toString("base64") } });
  }
  return { parts, text: null };
}
