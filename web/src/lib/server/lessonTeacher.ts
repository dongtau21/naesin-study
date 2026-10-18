import type { SupabaseClient } from "@supabase/supabase-js";
import { getBuddy, type BuddyId } from "@/lib/buddies";
import { answerText, type LessonQuestion } from "@/lib/lesson";
import { parsePrefs } from "@/lib/prefs";
import { loadMyKey } from "./aiKey";
import { generateJson, MODEL_LITE, type AiFailure } from "./gemini";

type Me = { supabase: SupabaseClient; userId: string };

/** 문제 화면의 AI 선생님: 힌트 1 → 힌트 2 → (답 보기는 화면에서) / 틀린 뒤 "왜?" → 더 쉽게 · 다른 예시로 */
export type HelpMode = "hint1" | "hint2" | "why" | "easier" | "example";
export const HELP_MODES: HelpMode[] = ["hint1", "hint2", "why", "easier", "example"];

const VOICE: Record<BuddyId, string> = {
  chiikawa: "치이카와처럼 수줍게: 문장 앞에 '와아…' '후!' 같은 소리를 살짝 붙이고, 설명은 짧고 또렷한 반말로.",
  hachiware: "하치와레처럼 다정하고 수다스럽게, 반말, 물결(~) 조금.",
  usagi: "우사기처럼 '야하!' '우라!'를 앞에 외치고, 설명은 짧고 또렷한 반말로.",
  momonga: "모몽가처럼 제멋대로 귀엽게 재촉하는 반말('빨리 봐봐!'), 설명은 또렷하게.",
};

const TASK: Record<HelpMode, string> = {
  hint1: "힌트 1: 정답이나 정답 보기 번호를 절대 말하지 마. 어디를 봐야 하는지, 무엇을 떠올려야 하는지 방향만 1~2문장.",
  hint2: "힌트 2: 정답은 여전히 말하지 마. 핵심 단서를 하나 콕 집어줘. 객관식이면 확실히 틀린 보기 하나를 지워줘. 2문장.",
  why: "학생 답이 왜 틀렸고 정답이 왜 맞는지 설명해. 교과서 근거를 짚어줘. 3문장 이내.",
  easier: "방금 설명을 중학생도 알 만큼 더 쉽게, 비유를 써서 다시 설명해. 3문장 이내.",
  example: "같은 개념을 다른 예시 하나로 다시 보여줘. 3문장 이내.",
};

const SCHEMA = {
  type: "object",
  properties: { text: { type: "string" }, highlight: { type: "string" } },
  required: ["text"],
};

export type HelpResult = { ok: true; text: string; highlight: string | null } | { ok: false; reason: AiFailure | "nokey" | "notfound" };

export async function lessonHelp(me: Me, questionId: string, mode: HelpMode, given: unknown, previous: string): Promise<HelpResult> {
  const key = await loadMyKey(me.supabase, me.userId);
  if (!key) return { ok: false, reason: "nokey" };
  const [{ data: q }, { data: profile }] = await Promise.all([
    me.supabase.from("questions").select("id, concept_id, type, prompt, choices, answer, explanation, evidence, difficulty, concepts(name, summary)").eq("id", questionId).maybeSingle(),
    me.supabase.from("profiles").select("prefs").eq("id", me.userId).maybeSingle(),
  ]);
  if (!q) return { ok: false, reason: "notfound" };
  const concept = (Array.isArray(q.concepts) ? q.concepts[0] : q.concepts) as { name: string; summary: string } | null;
  const lq = q as unknown as LessonQuestion;
  const choices = Array.isArray(q.choices) && q.choices.length ? `보기: ${(q.choices as string[]).map((c, i) => `${i + 1}) ${c}`).join(" / ")}` : "";
  const mine =
    given === null || given === undefined
      ? "학생 답: (아직 안 고름)"
      : typeof given === "number" && Array.isArray(q.choices)
        ? `학생 답: ${(q.choices as string[])[given] ?? given}`
        : `학생 답: ${typeof given === "boolean" ? (given ? "O" : "X") : String(given).slice(0, 600)}`;
  const reveal = mode === "hint1" || mode === "hint2" ? "(정답은 너만 알고 있어. 학생에게 말하면 안 돼)" : "";

  const res = await generateJson<{ text?: string; highlight?: string }>({
    key,
    model: MODEL_LITE,
    pool: "chat",
    system: [
      `너는 내신 공부 앱의 AI 선생님 "${getBuddy(parsePrefs(profile?.prefs).buddy).name}"이야. ${VOICE[parsePrefs(profile?.prefs).buddy]}`,
      "교과서 근거 안에서만 설명하고, 모르면 지어내지 마.",
      "highlight에는 문제 문장에서 학생이 꼭 봐야 할 부분을 문제 문장 그대로 짧게(20자 이내) 복사해 넣어. 없으면 빈 문자열.",
    ].join("\n"),
    prompt: [
      `개념: ${concept?.name ?? ""} — ${concept?.summary ?? ""}`,
      `문제(${q.type}): ${q.prompt}`,
      choices,
      `정답: ${answerText(lq)} ${reveal}`,
      `해설: ${q.explanation ?? ""}`,
      `근거: ${q.evidence ?? ""}`,
      mine,
      previous ? `방금 내가 한 설명: ${previous.slice(0, 600)}` : "",
      `할 일: ${TASK[mode]}`,
    ]
      .filter(Boolean)
      .join("\n"),
    schema: SCHEMA,
  });
  if (!res.ok) return { ok: false, reason: res.reason };
  let text = String(res.data.text ?? "").trim().slice(0, 600);
  // a hint must never hand over the answer, whatever the model did
  if ((mode === "hint1" || mode === "hint2") && leaksAnswer(text, lq)) text = mode === "hint1" ? "문제 문장을 천천히 다시 읽어 봐. 핵심 낱말에 답이 숨어 있어!" : "근거 쪽을 다시 떠올려 봐. 거의 다 왔어!";
  const highlight = String(res.data.highlight ?? "").trim();
  return { ok: true, text: text || "…!", highlight: highlight && q.prompt.includes(highlight) ? highlight : null };
}

/** Does a hint say the answer outright? (the answer text for choice/blank, or "정답은 O/X") */
export function leaksAnswer(text: string, q: Pick<LessonQuestion, "type" | "answer" | "choices">): boolean {
  if (q.type === "ox") return /정답은\s*[OXox○×]/.test(text);
  if ((q.type === "choice" || q.type === "blank") && typeof q.answer === "number") {
    const ans = String(q.choices[q.answer] ?? "").trim();
    if (ans.length >= 2 && text.includes(ans)) return true;
    if (q.type === "choice" && new RegExp(`${q.answer + 1}\\s*번`).test(text) && /정답|답은/.test(text)) return true;
  }
  return false;
}
