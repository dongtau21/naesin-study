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
import { SUBJECTS } from "@/lib/setup";
import { loadMyKey } from "./aiKey";
import { generateJson, MODEL_LITE, MODEL_MAIN, type AiFailure, type MediaPart } from "./gemini";
import { chunkPath, PAGES_PER_CHUNK } from "./pdf";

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

export type GenerateResult = { ok: true; made: number; remaining: number; busy?: boolean } | { ok: false; reason: AiFailure | "nokey" };

/** Concepts of the current exam's subjects that still have no questions (visible to me: mine + my group's). */
export async function conceptsWithoutQuestions(me: Me): Promise<ConceptRow[]> {
  const subjects = await examSubjects(me);
  let q = me.supabase
    .from("concepts")
    .select("id, name, summary, evidence, subject, page, photo, material_id, questions(count)")
    .order("created_at")
    .limit(500);
  if (subjects.length) q = q.in("subject", subjects);
  const { data } = await q;
  return ((data ?? []) as ConceptRow[]).filter((c) => (c.questions?.[0]?.count ?? 0) === 0);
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

  const parts = await sourceParts(me, first.material_id, batch);
  const subjectName = SUBJECTS.find((s) => s.id === first.subject)?.name ?? "알아서 판단";
  const gen = await generateJson<{ questions?: Record<string, unknown>[] }>({
    key,
    model: MODEL_MAIN,
    system: GENERATION_SYSTEM,
    prompt: generationPrompt(subjectName, batch),
    schema: QUESTIONS_SCHEMA,
    parts,
  });
  if (!gen.ok) return { ok: false, reason: gen.reason };

  const candidates: { conceptId: string; q: Question }[] = [];
  for (const g of gen.data.questions ?? []) {
    const concept = batch.find((c) => c.name === String(g.concept ?? "").trim()) ?? (batch.length === 1 ? batch[0] : null);
    const q = validateQuestion(fromGenerated(g));
    if (concept && q) candidates.push({ conceptId: concept.id, q });
  }

  const kept = await doubleCheck(key, candidates);
  if (kept.length) {
    await me.supabase.from("questions").insert(
      kept.map(({ conceptId, q }) => ({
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
  }
  return { ok: true, made: kept.length, remaining: Math.max(0, pending.length - batch.length) };
}

const MAX_CLAIM_TRIES = 5;

/** Pending concepts cut into batches of up to 3 that share a material (one source per Gemini call). */
export function candidateBatches(pending: { id: string; material_id: string }[]): string[][] {
  const byMaterial = new Map<string, string[]>();
  for (const c of pending) byMaterial.set(c.material_id, [...(byMaterial.get(c.material_id) ?? []), c.id]);
  const out: string[][] = [];
  for (const ids of byMaterial.values()) for (let i = 0; i < ids.length; i += 3) out.push(ids.slice(i, i + 3));
  return out;
}

/** The second model answers without seeing ours; only questions where both agree survive. */
async function doubleCheck(key: string, items: { conceptId: string; q: Question }[]) {
  const checkable = items.filter((i) => i.q.type !== "essay");
  if (checkable.length === 0) return items;
  const listing = checkable
    .map((i, n) => {
      const opts = "choices" in i.q ? `\n${i.q.choices.map((c, k) => `  ${k}) ${c}`).join("\n")}` : "";
      return `${n + 1}. [${i.q.type}] ${i.q.prompt}${opts}`;
    })
    .join("\n\n");
  const res = await generateJson<{ answers?: { n: number; answer_index?: number; answer_bool?: boolean }[] }>({
    key,
    model: MODEL_LITE,
    system: CHECK_SYSTEM,
    prompt: listing,
    schema: CHECK_SCHEMA,
  });
  if (!res.ok) return items.filter((i) => i.q.type === "essay");
  const answers = new Map((res.data.answers ?? []).map((a) => [a.n, a]));
  const agreed = checkable.filter((i, n) => {
    const a = answers.get(n + 1);
    return a !== undefined && agrees(i.q, i.q.type === "ox" ? a.answer_bool : a.answer_index);
  });
  return [...agreed, ...items.filter((i) => i.q.type === "essay")];
}

/** Ground questions in the real source: the PDF Gemini already holds, or the photos the concepts point to. */
async function sourceParts(me: Me, materialId: string, batch: ConceptRow[]): Promise<MediaPart[]> {
  const { data: m } = await me.supabase
    .from("materials")
    .select("id, owner_id, mime, range_from, chunk_count")
    .eq("id", materialId)
    .maybeSingle();
  if (!m) return [];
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
    for (const k of pieces) {
      const { data } = await me.supabase.storage.from("materials").download(chunkPath(m.owner_id, m.id, k));
      if (data) parts.push({ inline: { mime: "application/pdf", base64: Buffer.from(await data.arrayBuffer()).toString("base64") } });
    }
    return parts;
  }
  const photos = [...new Set(batch.map((c) => c.photo).filter((p): p is number => typeof p === "number"))].slice(0, 3);
  const parts: MediaPart[] = [];
  for (const n of photos) {
    const { data } = await me.supabase.storage.from("materials").download(storagePath(m.owner_id, m.id, n, "jpg"));
    if (data) parts.push({ inline: { mime: "image/jpeg", base64: Buffer.from(await data.arrayBuffer()).toString("base64") } });
  }
  return parts;
}
