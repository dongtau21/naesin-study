import type { SupabaseClient } from "@supabase/supabase-js";
import { getBuddy, type BuddyId } from "@/lib/buddies";
import { storagePath } from "@/lib/materials";
import { parsePrefs } from "@/lib/prefs";
import { SUBJECTS } from "@/lib/setup";
import { loadMyKey } from "./aiKey";
import { generateJson, MODEL_MAIN, type AiFailure, type MediaPart } from "./gemini";

type Me = { supabase: SupabaseClient; userId: string };

export type ChatMessage = { id: number; role: "me" | "buddy"; body: string; material_id: string | null; created_at: string };

const HISTORY = 12;
const MAX_CONCEPTS = 400;
const MAX_PHOTOS = 4;

/** How each friend talks in the chat (the lines in lib/buddies are the reference). */
const VOICE: Record<BuddyId, string> = {
  chiikawa: "치이카와: 수줍고 말이 짧아요. '와아…', '후!', '…!' 같은 소리를 먼저 내고, 뜻은 괄호 안에 짧게 적어요. 예: '와아…! (그거 꼭 외우자…!)'",
  hachiware: "하치와레: 수다스럽고 긍정적이에요. 반말, 물결(~)을 자주 써요. '어떻게든 될 거야~', '같이 하자!' 같은 말투.",
  usagi: "우사기: '야하!', '우라!', '하아?', '후웅' 같은 외침만 해요. 뜻은 괄호 안에 짧게 적어요. 예: '야하!! (사진 줘!)'",
  momonga: "모몽가: 제멋대로에 귀여운 척, 반말로 재촉해요. '빨리!', '싫어 싫어', '나 칭찬해!' 같은 말투.",
};

const SCHEMA = {
  type: "object",
  properties: {
    reply: { type: "string" },
    emphasize: {
      type: "array",
      items: { type: "object", properties: { n: { type: "integer" }, reason: { type: "string" } }, required: ["n", "reason"] },
    },
    wants_photo: { type: "boolean" },
  },
  required: ["reply", "emphasize", "wants_photo"],
};

function system(buddy: BuddyId) {
  const b = getBuddy(buddy);
  return [
    `너는 고등학생 친구들이 쓰는 내신 공부 앱의 AI 선생님 "${b.name}"이야. ${VOICE[b.id]}`,
    `너는 특정 과목 선생님이 아니라 영어·한국사·사회·과학을 다 같이 봐 주는 공부 친구 "${b.name}"야. 누가 물어도 자기를 "${b.name}"라고만 소개하고, 다른 이름이나 "영어쌤" 같은 과목 선생님이라고 하지 마. 학생 말 속의 "쌤"은 학교 선생님이야.`,
    "할 일: 학생이 수업에서 들은 것(\"쌤이 이거 꼭 나온대\", \"여기 중요하대\")이나 올린 필기·프린트 사진을 보고, 아래 개념 목록에서 해당하는 개념 번호를 emphasize에 넣어. reason은 학생 말을 15자 안쪽으로 줄여.",
    "목록에 딱 맞는 개념이 없거나 어디인지 애매하면 추측하지 말고, wants_photo를 true로 하고 필기나 교과서 그 쪽 사진을 달라고 해.",
    "사진에 형광펜·별표·밑줄·'중요' 같은 표시가 있는 부분이 강조된 거야.",
    "강조를 반영했으면 reply에서 무엇을 앞당겼는지 개념 이름으로 짧게 말해 (예: '관계대명사 what, 내일 계획 맨 앞에 넣었어!').",
    "공부 질문에는 짧고 정확하게 답해. 모르면 모른다고 해. 답장은 2~3문장, 한국어, 캐릭터 말투를 지키되 뜻은 분명하게.",
  ].join("\n");
}

export async function chatHistory(me: Me): Promise<ChatMessage[]> {
  const { data } = await me.supabase
    .from("teacher_messages")
    .select("id, role, body, material_id, created_at")
    .eq("user_id", me.userId)
    .order("id", { ascending: false })
    .limit(40);
  return ((data ?? []) as ChatMessage[]).reverse();
}

export type TeacherResult =
  | { ok: true; reply: ChatMessage; mine: ChatMessage; emphasized: string[]; wantsPhoto: boolean }
  | { ok: false; reason: AiFailure | "nokey" | "empty" | "saved" };

/** One turn: my message (and maybe a photo/PDF I just gave) → the buddy's answer, plus any 강조 marks saved. */
export async function teacherTurn(me: Me, text: string, materialId: string | null): Promise<TeacherResult> {
  const body = text.trim().slice(0, 2000);
  if (!body && !materialId) return { ok: false, reason: "empty" };
  const key = await loadMyKey(me.supabase, me.userId);
  if (!key) return { ok: false, reason: "nokey" };

  const [{ data: profile }, { data: exam }, history] = await Promise.all([
    me.supabase.from("profiles").select("prefs").eq("id", me.userId).maybeSingle(),
    me.supabase.from("exams").select("name, exam_date, exam_subjects(subject)").eq("user_id", me.userId).maybeSingle(),
    chatHistory(me),
  ]);
  const buddy = parsePrefs(profile?.prefs).buddy;
  const subjects = ((exam?.exam_subjects as { subject: string }[] | null) ?? []).map((s) => s.subject);
  const { data: concepts } = await me.supabase
    .from("concepts")
    .select("id, name, subject")
    .in("subject", subjects.length ? subjects : SUBJECTS.map((s) => s.id))
    .order("created_at")
    .limit(MAX_CONCEPTS);
  const list = (concepts ?? []) as { id: string; name: string; subject: string }[];
  const subjectName = (id: string) => SUBJECTS.find((s) => s.id === id)?.name ?? id;

  // a photo just given in the chat goes to the AI as well (a PDF is read by the normal reading instead)
  const parts: MediaPart[] = [];
  let materialNote = "";
  if (materialId) {
    const { data: m } = await me.supabase.from("materials").select("id, owner_id, mime, file_count, title").eq("id", materialId).maybeSingle();
    if (m) {
      materialNote = `\n(학생이 방금 "${m.title}"을(를) 올렸어. ${m.mime === "image/jpeg" ? "사진을 같이 보낼게." : "PDF라 따로 읽는 중이야."})`;
      if (m.mime === "image/jpeg") {
        for (let i = 1; i <= Math.min(MAX_PHOTOS, m.file_count as number); i++) {
          const { data } = await me.supabase.storage.from("materials").download(storagePath(m.owner_id as string, m.id as string, i, "jpg"));
          if (data) parts.push({ inline: { mime: "image/jpeg", base64: Buffer.from(await data.arrayBuffer()).toString("base64") } });
        }
      }
    }
  }

  const prompt = [
    exam ? `시험: ${exam.name} (${exam.exam_date}), 과목: ${subjects.map(subjectName).join(", ")}` : "시험: 아직 등록 안 함",
    `개념 목록 (번호. 과목 · 이름):\n${list.map((c, i) => `${i + 1}. ${subjectName(c.subject)} · ${c.name}`).join("\n") || "(아직 없음 — 자료를 올리면 생겨요)"}`,
    `지난 대화:\n${history.slice(-HISTORY).map((h) => `${h.role === "me" ? "학생" : "나"}: ${h.body}`).join("\n") || "(처음)"}`,
    `학생: ${body || "(사진만 보냄)"}${materialNote}`,
  ].join("\n\n");

  const res = await generateJson<{ reply?: string; emphasize?: { n?: number; reason?: string }[]; wants_photo?: boolean }>({
    key,
    model: MODEL_MAIN,
    fallback: true,
    pool: "chat",
    system: system(buddy),
    prompt,
    schema: SCHEMA,
    parts,
  });
  if (!res.ok) return { ok: false, reason: res.reason };

  const marks = (res.data.emphasize ?? [])
    .map((e) => ({ concept: list[(e.n ?? 0) - 1], reason: String(e.reason ?? "").slice(0, 200) }))
    .filter((e): e is { concept: (typeof list)[number]; reason: string } => !!e.concept);
  if (marks.length) {
    await me.supabase.from("emphasis").upsert(marks.map((e) => ({ user_id: me.userId, concept_id: e.concept.id, reason: e.reason })));
  }

  const reply = String(res.data.reply ?? "").trim().slice(0, 2000) || "…!";
  const { data: saved, error } = await me.supabase
    .from("teacher_messages")
    .insert([
      { user_id: me.userId, role: "me", body: body || "사진을 보냈어요", material_id: materialId },
      { user_id: me.userId, role: "buddy", body: reply },
    ])
    .select("id, role, body, material_id, created_at");
  if (error || !saved || saved.length !== 2) return { ok: false, reason: "saved" };
  const [mine, answer] = saved as ChatMessage[];
  return { ok: true, mine, reply: answer, emphasized: marks.map((e) => e.concept.name), wantsPhoto: !!res.data.wants_photo };
}

/** Concepts I marked as 쌤 강조 (planner + path). */
export async function myEmphasis(me: Me): Promise<Set<string>> {
  const { data } = await me.supabase.from("emphasis").select("concept_id").eq("user_id", me.userId);
  return new Set((data ?? []).map((r) => r.concept_id as string));
}
