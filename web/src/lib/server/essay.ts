import type { SupabaseClient } from "@supabase/supabase-js";
import { loadMyKey } from "./aiKey";
import { generateJson, MODEL_MAIN, type AiFailure } from "./gemini";

type Me = { supabase: SupabaseClient; userId: string };

export type EssayGrade = { points: { point: string; score: number; met: boolean; why: string }[]; earned: number; total: number; correct: boolean; feedback: string };

const SCHEMA = {
  type: "OBJECT",
  properties: {
    points: {
      type: "ARRAY",
      items: { type: "OBJECT", properties: { n: { type: "INTEGER" }, met: { type: "BOOLEAN" }, why: { type: "STRING" } }, required: ["n", "met", "why"] },
    },
    feedback: { type: "STRING" },
  },
  required: ["points", "feedback"],
};

const SYSTEM = `너는 한국 고등학교 내신 서술형 채점 선생님이야.
- 채점 기준(요소)마다 학생 답에 그 내용이 들어 있으면 met=true. 표현이 달라도 뜻이 맞으면 인정, 틀린 사실이 섞이면 불인정.
- why는 그 요소를 왜 인정/불인정했는지 한 문장(해요체).
- feedback은 다음에 더 좋게 쓰는 법 한두 문장(해요체).`;

/** 내신식 부분점수: each scoring point ✓/✕; 60% of the points or more counts as correct. */
export async function gradeEssay(me: Me, questionId: string, text: string, recheck = false): Promise<{ ok: true; grade: EssayGrade } | { ok: false; reason: AiFailure | "nokey" | "notfound" | "empty" }> {
  const answer = text.trim().slice(0, 1500);
  if (!answer) return { ok: false, reason: "empty" };
  const { data: q } = await me.supabase.from("questions").select("type, prompt, answer").eq("id", questionId).maybeSingle();
  if (!q || q.type !== "essay") return { ok: false, reason: "notfound" };
  const key = await loadMyKey(me.supabase, me.userId);
  if (!key) return { ok: false, reason: "nokey" };

  const spec = q.answer as { points: { point: string; score: number }[]; model: string };
  const criteria = spec.points.map((p, i) => `${i + 1}. ${p.point} (${p.score}점)`).join("\n");
  const res = await generateJson<{ points?: { n: number; met: boolean; why: string }[]; feedback?: string }>({
    key,
    model: MODEL_MAIN,
    // "다시 봐줘": a second, slower look that doesn't just repeat the first verdict
    system: recheck ? `${SYSTEM}
- 학생이 채점이 이상하다고 다시 봐 달라고 했어. 앞의 판단에 기대지 말고 요소마다 학생 답을 한 줄씩 다시 대조해. 뜻이 맞으면 너그럽게 인정해.` : SYSTEM,
    prompt: `문제: ${q.prompt}\n\n채점 기준:\n${criteria}\n\n모범 답안: ${spec.model}\n\n학생 답:\n${answer}`,
    schema: SCHEMA,
  });
  if (!res.ok) return { ok: false, reason: res.reason };

  const byN = new Map((res.data.points ?? []).map((p) => [p.n, p]));
  const points = spec.points.map((p, i) => {
    const g = byN.get(i + 1);
    return { point: p.point, score: p.score, met: !!g?.met, why: String(g?.why ?? "").slice(0, 200) };
  });
  const total = points.reduce((s, p) => s + p.score, 0);
  const earned = points.filter((p) => p.met).reduce((s, p) => s + p.score, 0);
  return {
    ok: true,
    grade: { points, earned, total, correct: total > 0 && earned / total >= 0.6, feedback: String(res.data.feedback ?? "").slice(0, 400) },
  };
}

const READ_SCHEMA = { type: "OBJECT", properties: { text: { type: "STRING" }, unsure: { type: "BOOLEAN" } }, required: ["text", "unsure"] };

/** 손글씨 → 글자: what the AI read, shown to the student to fix before grading. */
export async function readHandwriting(
  me: Me,
  questionId: string,
  imageBase64: string,
): Promise<{ ok: true; text: string; unsure: boolean } | { ok: false; reason: AiFailure | "nokey" | "notfound" | "empty" }> {
  if (!imageBase64 || imageBase64.length > 6_000_000) return { ok: false, reason: "empty" };
  const { data: q } = await me.supabase.from("questions").select("type, prompt").eq("id", questionId).maybeSingle();
  if (!q || q.type !== "essay") return { ok: false, reason: "notfound" };
  const key = await loadMyKey(me.supabase, me.userId);
  if (!key) return { ok: false, reason: "nokey" };
  const res = await generateJson<{ text?: string; unsure?: boolean }>({
    key,
    model: MODEL_MAIN,
    fallback: true,
    system: "너는 학생 손글씨를 그대로 옮겨 적는 사람이야. 고치거나 보태지 말고 쓴 그대로 적어. 줄바꿈은 유지. 알아볼 수 없는 글자는 □로 적고 unsure=true.",
    prompt: `이 손글씨는 다음 문제의 답이야 (맥락 참고용, 내용을 보태지 마): ${q.prompt}`,
    schema: READ_SCHEMA,
    parts: [{ inline: { mime: "image/jpeg", base64: imageBase64 } }],
  });
  if (!res.ok) return { ok: false, reason: res.reason };
  return { ok: true, text: String(res.data.text ?? "").trim().slice(0, 1500), unsure: !!res.data.unsure };
}
