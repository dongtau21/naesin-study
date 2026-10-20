import type { SupabaseClient } from "@supabase/supabase-js";
import type { NoteStage, PackNote, PackQuestion } from "@/lib/packs";
import { loadGroupKeys, loadMyKey } from "./aiKey";
import { generateJson, MODEL_MAIN, type AiFailure } from "./gemini";
import { getPack } from "./packs";

type Me = { supabase: SupabaseClient; userId: string };

/** 42P01 = migration 0020 not run yet: the app works without 내 자료 until then. */
export async function listNotes(me: Me, packId: string): Promise<PackNote[]> {
  const { data } = await me.supabase.from("pack_notes").select("id, text, points, questions, created_at, stage").eq("pack_id", packId).order("created_at");
  // 0023 전 (stage 칸 없음) → 예전처럼
  if (!data) return ((await me.supabase.from("pack_notes").select("id, text, points, questions, created_at").eq("pack_id", packId).order("created_at")).data ?? []) as PackNote[];
  return (data ?? []) as PackNote[];
}

/** How many notes I added per pack (for the home path). */
export async function noteCounts(me: Me): Promise<Record<string, number>> {
  const { data } = await me.supabase.from("pack_notes").select("pack_id");
  const out: Record<string, number> = {};
  for (const r of data ?? []) out[r.pack_id as string] = (out[r.pack_id as string] ?? 0) + 1;
  return out;
}

const READ = { type: "OBJECT", properties: { text: { type: "STRING" } }, required: ["text"] };
const MAKE = {
  type: "OBJECT",
  properties: {
    points: { type: "ARRAY", items: { type: "STRING" } },
    questions: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          type: { type: "STRING", enum: ["ox", "choice"] },
          prompt: { type: "STRING" },
          answer: { type: "STRING" },
          choices: { type: "ARRAY", items: { type: "STRING" } },
          explanation: { type: "STRING" },
        },
        required: ["type", "prompt", "answer", "explanation"],
      },
    },
  },
  required: ["points", "questions"],
};

/**
 * Adds a note: a photo is read into text first, then the AI writes 핵심 정리 + 문제 from that text alone,
 * in the unit's context (so 한국사 notes never pick up 사회 terms).
 */
export async function addNote(
  me: Me,
  packId: string,
  input: { text?: string; imageBase64?: string; stage?: NoteStage; ask?: string },
): Promise<{ ok: true; note: PackNote } | { ok: false; reason: AiFailure | "invalid" | "setup" | "empty" }> {
  const pack = getPack(packId);
  if (!pack) return { ok: false, reason: "invalid" };
  const key = (await loadMyKey(me.supabase, me.userId)) ?? "";
  const moreKeys = await loadGroupKeys(me.supabase);
  let text = (input.text ?? "").trim().slice(0, 6000);
  if (input.imageBase64) {
    if (input.imageBase64.length > 8_000_000) return { ok: false, reason: "invalid" };
    const read = await generateJson<{ text?: string }>({
      key,
      moreKeys,
      model: MODEL_MAIN,
      fallback: true,
      thinking: "low",
      system: "너는 학생 필기·교과서 사진을 글자로 옮겨 적는 사람이야. 보이는 그대로 적고 보태지 마. 줄바꿈 유지. 표는 '항목: 내용'으로. 알아볼 수 없는 글자는 □.",
      prompt: `과목·단원(맥락 참고용): ${pack.book} / ${pack.title}`,
      schema: READ,
      parts: [{ inline: { mime: "image/jpeg", base64: input.imageBase64 } }],
    });
    if (!read.ok) return { ok: false, reason: read.reason };
    text = [text, String(read.data.text ?? "").trim()].filter(Boolean).join("\n\n").slice(0, 6000);
  }
  if (!text) return { ok: false, reason: "empty" };

  const made = await generateJson<{ points?: unknown[]; questions?: { type?: string; prompt?: string; answer?: string; choices?: unknown[]; explanation?: string }[] }>({
    key,
    moreKeys,
    model: MODEL_MAIN,
    fallback: true,
    pool: "material",
    system:
      "너는 한국 고등학생 내신 선생님이야. 학생이 단원에 덧붙인 자료로 (1) 외워야 할 핵심 정리 3~8줄 (2) 그 자료로만 풀 수 있는 문제 4~8개를 만들어. 자료에 문제집 문제가 있으면 그 문제를 원문 그대로 옮기고 정답을 풀어서 넣어. " +
      "자료에 없는 내용은 절대 보태지 마. 다른 과목 용어 금지. ox는 answer에 'O' 또는 'X'. choice는 보기 5개, answer는 정답 보기의 글자 그대로. 해설은 길고 친절하게: 정답 → 왜(근거) → 보기마다 왜 맞고 틀린지.",
    prompt: `과목·단원: ${pack.book} / ${pack.title}${input.ask ? `\n학생 요청: ${input.ask}` : ""}\n\n학생 자료:\n${text}`,
    schema: MAKE,
  });
  if (!made.ok) return { ok: false, reason: made.reason };
  const points = (made.data.points ?? []).filter((p): p is string => typeof p === "string").slice(0, 10).map((p) => p.slice(0, 300));
  const questions: PackQuestion[] = [];
  for (const q of made.data.questions ?? []) {
    const prompt = String(q.prompt ?? "").slice(0, 600);
    const explanation = String(q.explanation ?? "").slice(0, 1500);
    if (!prompt) continue;
    if (q.type === "ox") questions.push({ type: "ox", prompt, answer: /^o/i.test(String(q.answer ?? "").trim()), explanation, source: "내 자료" });
    else {
      const choices = (q.choices ?? []).filter((c): c is string => typeof c === "string").slice(0, 5).map((c) => c.slice(0, 200));
      const answer = choices.indexOf(String(q.answer ?? ""));
      if (choices.length >= 2 && answer >= 0) questions.push({ type: "choice", prompt, choices, answer, explanation, source: "내 자료" });
    }
  }
  const { data, error } = await me.supabase.from("pack_notes").insert({ pack_id: packId, text, points, questions: questions.slice(0, 10), ...(input.stage && input.stage !== "checks" ? { stage: input.stage } : {}) }).select("id, text, points, questions, created_at").single();
  if (error) return { ok: false, reason: error.code === "42P01" ? "setup" : "failed" };
  return { ok: true, note: data as PackNote };
}

export async function deleteNote(me: Me, id: string): Promise<boolean> {
  const { error } = await me.supabase.from("pack_notes").delete().eq("id", id);
  return !error;
}
