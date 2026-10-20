// 내 돌다리: AI 어시스턴트가 만드는 나만의 돌다리 (projects 표, 0023). 공부 팩과 같은 모양이라 같은 공부 화면으로 푼다.
//   cram = 벼락치기: 올린 파일·사진(+ 요구사항)을 원문 그대로 문장으로 나누고 빈칸·문제를 붙인다 (AI 한 번)
//   mix  = 이미 있는 팩 문제를 골라 묶는다 (AI 0번): 어려운 문제 / 못 고친 오답 / 섞어서
import type { SupabaseClient } from "@supabase/supabase-js";
import { storagePath } from "@/lib/materials";
import type { Pack, PackLine, PackQuestion, PackSubject } from "@/lib/packs";
import { openWrongs, packSteps, type QuizKey } from "@/lib/packSteps";
import { loadGroupKeys, loadMyKey } from "./aiKey";
import { generateJson, MODEL_MAIN, type AiFailure, type MediaPart } from "./gemini";
import { listProgress } from "./packProgress";
import { getPack, listPacks } from "./packs";
import { pageTexts } from "./pdf";
import { studyDate } from "@/lib/setup";

type Me = { supabase: SupabaseClient; userId: string };
const BUCKET = "materials";

export const PROJECT_ID = /^p-[0-9a-f-]{36}$/;
export type ProjectSummary = { id: string; title: string; kind: "cram" | "mix"; deadline: string | null; goal: string; steps: number; questions: number; created?: string };

const SUBJECTS: PackSubject[] = ["english", "korean_history", "social", "science"];
export const blankPack = (id: string, subject: PackSubject, title: string): Pack => ({
  id,
  subject,
  book: "내 돌다리",
  title,
  order: 0,
  context: [],
  lines: [],
  keys: [],
  checks: [],
  explain: [],
  practice1: [],
  practice2: [],
  practice3: [],
  deep: { patterns: [], traps: [], tips: [], questions: [] },
});

/** 42P01 = 0023 not run yet → no projects (the rest of the app is fine). */
export async function listProjects(me: Me): Promise<ProjectSummary[]> {
  const { data } = await me.supabase.from("projects").select("id, title, kind, deadline, pack, created_at").order("created_at", { ascending: false }).limit(20);
  return (data ?? []).map((r) => {
    const pack = r.pack as Pack;
    return { id: `p-${r.id}`, title: r.title as string, kind: r.kind as "cram" | "mix", deadline: (r.deadline as string | null) ?? null, goal: pack.cram?.goal ?? "", steps: packSteps(pack).length, questions: pack.checks.length, created: studyDate(new Date(r.created_at as string)) };
  });
}

export async function getProject(me: Me, id: string): Promise<Pack | null> {
  if (!PROJECT_ID.test(id)) return null;
  const { data } = await me.supabase.from("projects").select("pack").eq("id", id.slice(2)).maybeSingle();
  return data ? { ...(data.pack as Pack), id } : null;
}

export async function deleteProject(me: Me, id: string): Promise<boolean> {
  if (!PROJECT_ID.test(id)) return false;
  const { error } = await me.supabase.from("projects").delete().eq("id", id.slice(2));
  return !error;
}

async function save(me: Me, kind: "cram" | "mix", pack: Pack, deadline: string | null): Promise<{ ok: true; id: string; title: string } | { ok: false; reason: "setup" | "failed" }> {
  const { data, error } = await me.supabase.from("projects").insert({ title: pack.title.slice(0, 80), kind, deadline, pack }).select("id").single();
  if (error || !data) return { ok: false, reason: error?.code === "42P01" ? "setup" : "failed" };
  return { ok: true, id: `p-${data.id}`, title: pack.title };
}

export type MixPick = "hard" | "wrongs" | "all" | "exam";

/** 팩 문제 모음 (AI 없이): 고른 팩들에서 어려운 문제(실전 3·심화·실전 2) / 못 고친 오답 / 섞어서 count개. */
export async function composeMix(me: Me, opts: { title: string; packIds: string[]; pick: MixPick; count: number; hidden: string[] }) {
  const ids = (opts.packIds.length ? opts.packIds : listPacks().map((p) => p.id)).filter((id) => getPack(id) && !opts.hidden.includes(id));
  const count = Math.max(5, Math.min(40, opts.count || 20));
  const progress = opts.pick === "wrongs" || opts.pick === "exam" ? await listProgress(me) : {};
  const wrongFirst: PackQuestion[] = [];
  const picked: PackQuestion[] = [];
  const label = (p: Pack, q: PackQuestion) => ({ ...q, source: [p.title, q.source].filter(Boolean).join(" · ") }) as PackQuestion;
  for (const id of ids) {
    const p = getPack(id)!;
    if (opts.pick === "wrongs" || opts.pick === "exam") {
      const list: Record<string, PackQuestion[]> = { checks: p.checks, practice1: p.practice1, practice2: p.practice2, practice3: p.practice3, deep: p.deep.questions };
      for (const r of openWrongs(progress[id] as Parameters<typeof openWrongs>[0])) {
        const q = list[r.key as Exclude<QuizKey, "wrongs">]?.[r.i];
        if (q) (opts.pick === "exam" ? wrongFirst : picked).push(label(p, q));
      }
      // 모의고사: 오답 뒤에 내신형·심화를 범위 전체에서 고르게
      if (opts.pick === "exam") picked.push(...[...p.practice2, ...p.practice3, ...p.deep.questions, ...p.practice1].filter((q) => q.type !== "essay").map((q) => label(p, q)));
    } else if (opts.pick === "hard") picked.push(...[...p.practice3, ...p.deep.questions, ...p.practice2].map((q) => label(p, q)));
    else picked.push(...[...p.checks, ...p.practice1, ...p.practice2, ...p.practice3].map((q) => label(p, q)));
  }
  // 팩마다 골고루: 순서를 섞되 같은 요청이면 같은 결과
  const spread = picked.map((q, i) => ({ q, k: (i * 2654435761) % 1000003 })).sort((a, b) => a.k - b.k).map((x) => x.q);
  const chosen = (opts.pick === "wrongs" ? picked : [...wrongFirst.slice(0, Math.floor(count / 3)), ...spread]).slice(0, count);
  if (!chosen.length) return { ok: false as const, reason: "empty" as const };
  const first = getPack(ids[0]);
  const pack = blankPack("", first?.subject ?? "korean_history", opts.title || (opts.pick === "hard" ? "어려운 문제 모음" : opts.pick === "wrongs" ? "오답 모음" : opts.pick === "exam" ? "직전 모의고사" : "문제 모음"));
  pack.checks = chosen;
  pack.cram = { kind: "mix", goal: opts.pick === "hard" ? "어려운 문제 집중" : opts.pick === "wrongs" ? "못 고친 오답 다시" : opts.pick === "exam" ? "시험 직전: 오답 먼저, 범위 전체 고르게" : "골고루 풀기" };
  return save(me, "mix", pack, null);
}

/** 올린 자료의 글자·사진 (벼락치기·내 자료용). PDF는 글자가 있으면 글자, 없으면 PDF 그대로 AI에게. */
export async function materialSource(me: Me, materialId: string): Promise<{ text: string; parts: MediaPart[]; title: string } | null> {
  const { data: m } = await me.supabase.from("materials").select("id, owner_id, mime, file_count, title").eq("id", materialId).maybeSingle();
  if (!m) return null;
  const parts: MediaPart[] = [];
  let text = "";
  const n = Math.min(8, Number(m.file_count) || 1);
  for (let i = 1; i <= n; i++) {
    const isPdf = m.mime === "application/pdf";
    const { data } = await me.supabase.storage.from(BUCKET).download(storagePath(m.owner_id as string, m.id as string, i, isPdf ? "pdf" : "jpg"));
    if (!data) continue;
    const bytes = new Uint8Array(await data.arrayBuffer());
    if (!isPdf) {
      parts.push({ inline: { mime: "image/jpeg", base64: Buffer.from(bytes).toString("base64") } });
      continue;
    }
    const pages = await pageTexts(bytes);
    const joined = (pages ?? []).join("\n").trim();
    if (joined.length > 200) text += `${joined}\n`;
    else if (bytes.length < 15_000_000) parts.push({ inline: { mime: "application/pdf", base64: Buffer.from(bytes).toString("base64") } });
  }
  return { text: text.slice(0, 60_000), parts, title: m.title as string };
}

const CRAM = {
  type: "OBJECT",
  properties: {
    title: { type: "STRING" },
    subject: { type: "STRING", enum: SUBJECTS },
    lines: { type: "ARRAY", items: { type: "OBJECT", properties: { text: { type: "STRING" }, meaning: { type: "STRING" }, cloze: { type: "STRING" }, section: { type: "STRING" } }, required: ["text", "meaning", "cloze"] } },
    keys: { type: "ARRAY", items: { type: "OBJECT", properties: { term: { type: "STRING" }, meaning: { type: "STRING" } }, required: ["term", "meaning"] } },
    questions: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { type: { type: "STRING", enum: ["ox", "choice"] }, prompt: { type: "STRING" }, answer: { type: "STRING" }, choices: { type: "ARRAY", items: { type: "STRING" } }, explanation: { type: "STRING" } },
        required: ["type", "prompt", "answer", "explanation"],
      },
    },
  },
  required: ["title", "subject", "lines", "keys", "questions"],
};

/** AI의 문제(답이 글자) → 팩 문제(답이 번호). 안 맞는 건 버린다. */
export function toQuestions(raw: { type?: string; prompt?: string; answer?: string; choices?: unknown[]; explanation?: string }[] | undefined, source: string): PackQuestion[] {
  const out: PackQuestion[] = [];
  for (const q of raw ?? []) {
    const prompt = String(q.prompt ?? "").slice(0, 800);
    const explanation = String(q.explanation ?? "").slice(0, 1500);
    if (!prompt) continue;
    if (q.type === "ox") out.push({ type: "ox", prompt, answer: /^o/i.test(String(q.answer ?? "").trim()), explanation, source });
    else {
      const choices = (q.choices ?? []).filter((c): c is string => typeof c === "string").slice(0, 5).map((c) => c.slice(0, 300));
      const answer = choices.indexOf(String(q.answer ?? ""));
      if (choices.length >= 2 && answer >= 0) out.push({ type: "choice", prompt, choices, answer, explanation, source });
    }
  }
  return out;
}

/**
 * 벼락치기 돌다리: 자료(글자·사진·PDF) + 요구사항 → 원문 문장 전부(빈칸 표시) + 핵심 + 확인 문제.
 * verbatim이면 원문을 한 글자도 바꾸지 않는다 (복원·본문암기 단계까지 들어감).
 */
export async function makeCram(
  me: Me,
  opts: { title: string; goal: string; deadline: string | null; verbatim: boolean; text: string; materialId: string | null },
): Promise<{ ok: true; id: string; title: string } | { ok: false; reason: AiFailure | "empty" | "setup" | "nokey" }> {
  const key = await loadMyKey(me.supabase, me.userId);
  const moreKeys = await loadGroupKeys(me.supabase);
  const src = opts.materialId ? await materialSource(me, opts.materialId) : null;
  const text = [opts.text.trim(), src?.text ?? ""].filter(Boolean).join("\n\n").slice(0, 60_000);
  const parts = src?.parts ?? [];
  if (!text && !parts.length) return { ok: false, reason: "empty" };
  const res = await generateJson<{ title?: string; subject?: string; lines?: { text?: string; meaning?: string; cloze?: string; section?: string }[]; keys?: { term?: string; meaning?: string }[]; questions?: { type?: string; prompt?: string; answer?: string; choices?: unknown[]; explanation?: string }[] }>({
    key: key ?? "",
    moreKeys,
    model: MODEL_MAIN,
    fallback: true,
    system: [
      "너는 한국 고등학생의 벼락치기 암기를 돕는 선생님이야. 학생이 준 자료를 외우기 좋은 돌다리로 바꿔.",
      "lines: 자료의 외울 내용을 처음부터 끝까지 '하나도 빠짐없이' 1~2문장씩 나눠. 자료에 없는 내용은 절대 보태지 마.",
      opts.verbatim
        ? "학생이 원문 그대로(토씨 하나까지) 외워야 해: text는 자료의 글자를 한 글자도 바꾸지 말고 그대로 옮겨. 맞춤법도 고치지 마."
        : "text는 자료 원문 그대로 옮겨 (요약 금지).",
      "meaning: 그 문장을 쉬운 말로 풀어 쓴 설명(영어면 해석). cloze: text와 똑같은 문장에서 외워야 할 낱말·숫자·용어를 [[ ]]로 감싸 (문장마다 1~4개).",
      "section: 자료에 소제목·번호가 있으면 그 이름 (없으면 빈칸). keys: 꼭 외울 용어와 뜻.",
      "questions: 자료만으로 풀 수 있는 확인 문제 8~15개 (ox와 5지선다 choice 섞어서). ox의 answer는 'O' 또는 'X', choice의 answer는 정답 보기 글자 그대로.",
      "explanation은 길고 친절하게: 정답 → 왜 맞는지(자료 근거) → 보기마다 왜 맞고 틀린지 → 헷갈리는 것.",
      "title: 자료 내용을 나타내는 짧은 이름 (학생이 이름을 줬으면 그걸로).",
    ].join("\n"),
    prompt: `학생 요구사항: ${opts.goal || "(없음)"}${opts.deadline ? `\n마감: ${opts.deadline}` : ""}${opts.title ? `\n이름: ${opts.title}` : ""}\n\n자료:\n${text || "(사진·PDF로 첨부)"}`,
    schema: CRAM,
    parts,
  });
  if (!res.ok) return { ok: false, reason: res.reason };
  const lines: PackLine[] = (res.data.lines ?? [])
    .map((l) => ({ text: String(l.text ?? "").trim(), meaning: String(l.meaning ?? "").trim(), cloze: String(l.cloze ?? "").trim(), section: String(l.section ?? "").trim() || undefined }))
    .filter((l) => l.text)
    .slice(0, 300)
    .map((l) => ({ ...l, cloze: l.cloze.replace(/\[\[|\]\]/g, "") === l.text ? l.cloze : l.text }));
  if (!lines.length) return { ok: false, reason: "empty" };
  // 소단원이 하나도 없으면 conceptParts가 한 덩어리로 → 12문장씩 끊어서 "1부·2부…"
  if (!lines.some((l) => l.section)) lines.forEach((l, i) => (l.section = `${Math.floor(i / 12) + 1}부`));
  const subject = SUBJECTS.includes(res.data.subject as PackSubject) ? (res.data.subject as PackSubject) : "korean_history";
  const pack = blankPack("", subject, (opts.title || String(res.data.title ?? "") || src?.title || "벼락치기").slice(0, 80));
  pack.lines = lines;
  pack.keys = (res.data.keys ?? []).map((k) => ({ term: String(k.term ?? "").slice(0, 100), meaning: String(k.meaning ?? "").slice(0, 400) })).filter((k) => k.term).slice(0, 60);
  pack.checks = toQuestions(res.data.questions, "벼락치기").slice(0, 20);
  pack.cram = { kind: "cram", goal: opts.goal.slice(0, 300), deadline: opts.deadline ?? undefined, verbatim: opts.verbatim };
  return save(me, "cram", pack, opts.deadline);
}
