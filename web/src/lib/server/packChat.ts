import type { SupabaseClient } from "@supabase/supabase-js";
import type { NoteStage, Pack, PackLine } from "@/lib/packs";
import { fieldStream } from "@/lib/partialJson";
import { loadGroupKeys, loadMyKey } from "./aiKey";
import { generateJson, MODEL_MAIN, type AiFailure } from "./gemini";
import { getPack } from "./packs";
import { composeMix, getProject } from "./projects";
import { getReview } from "./reviewPacks";
import type { Done, Job } from "./teacher";

type Me = { supabase: SupabaseClient; userId: string };
export type ChatTurn = { role: "me" | "ai"; text: string };
export type PackChatResult = { ok: true; text: string; done: Done[]; jobs: Job[] } | { ok: false; reason: AiFailure | "notfound" };

const STAGES: NoteStage[] = ["checks", "practice1", "practice2", "practice3", "deep"];
const words = (t: string) => t.replace(/\[\[|\]\]/g, "").split(/[^0-9A-Za-z가-힣]+/).filter((w) => w.length >= 2);

/** The pack's 개념 문장 closest to what is on screen and what was asked — the tutor answers from these. */
function nearLines(lines: PackLine[], about: string, n = 14): PackLine[] {
  const want = new Set(words(about));
  return lines
    .map((l, i) => ({ l, i, s: words(`${l.text} ${l.cloze}`).filter((w) => want.has(w)).length }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, n)
    .sort((a, b) => a.i - b.i)
    .map((x) => x.l);
}

const SCHEMA = {
  type: "OBJECT",
  properties: {
    text: { type: "STRING" },
    actions: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          type: { type: "STRING", enum: ["make", "save", "hard", "wrongs"] },
          target: { type: "STRING", enum: STAGES },
          ask: { type: "STRING" },
          points: { type: "ARRAY", items: { type: "STRING" } },
        },
        required: ["type"],
      },
    },
  },
  required: ["text", "actions"],
  // text가 먼저 와야 글자가 오는 대로 보여 줄 수 있다
  propertyOrdering: ["text", "actions"],
};

/**
 * 공부 화면의 미니 채팅: 지금 보고 있는 문제·개념(topic)을 알고, 그 팩의 교과서 문장 안에서 길고 친절하게 설명한다.
 * 아직 안 푼 문제면 정답을 바로 말하지 않고 생각할 길부터 알려 준다. 말하면 이 단원을 바로 바꾼다:
 * 비슷한·어려운 문제 새로 만들어 넣기, 설명을 내 자료로 저장, 어려운 문제 모음, 오답 다시 풀기.
 */
export async function packChat(me: Me, packId: string, topic: string, turns: ChatTurn[], onText?: (soFar: string) => void): Promise<PackChatResult> {
  const pack: Pack | null = getPack(packId) ?? (await getProject(me, packId)) ?? (await getReview(me, packId));
  if (!pack) return { ok: false, reason: "notfound" };
  const own = !pack.cram; // 내 돌다리엔 문제를 얹지 않는다 (공부 팩만)
  const [key, moreKeys] = await Promise.all([loadMyKey(me.supabase, me.userId), loadGroupKeys(me.supabase)]);
  const last = turns.filter((t) => t.role === "me").at(-1)?.text ?? "";
  const ground = nearLines(pack.lines, `${topic} ${last}`);
  const res = await generateJson<{ text?: string; actions?: { type?: string; target?: string; ask?: string; points?: unknown[] }[] }>({
    key: key ?? "",
    moreKeys,
    model: MODEL_MAIN,
    fallback: true,
    thinking: "low",
    hedgeMs: 2000,
    hedgeMax: 3,
    timeoutMs: 25_000,
    system: [
      "너는 고등학생 내신 공부 앱 안의 과외 선생님이야. 학생이 공부하다가 막힌 걸 옆에서 바로 물어보는 미니 채팅이야. Claude처럼 정확하고 친절하게.",
      "친근한 반말로, 설명은 성의 있게: 결론 → 왜 그런지(원인·흐름) → 헷갈리는 비슷한 개념과의 차이 → 시험에 어떻게 나오는지.",
      "'교과서 근거' 안의 사실을 중심으로 써. 근거에 없는 사실은 지어내지 말고, 확실하지 않으면 그렇다고 말해.",
      "'지금 화면'이 아직 안 푼 문제면 정답을 바로 말하지 말고 생각할 단서부터 줘. 학생이 정답을 달라고 하거나 이미 푼 문제면 정답과 보기별 이유를 다 설명해.",
      "마크다운 기호(#, *, 표)는 쓰지 말고 줄바꿈과 '•'만 써. 질문의 무게에 맞춰 길이 조절 (설명이면 8~16줄).",
      own
        ? [
            "학생이 요청하면 actions로 이 단원을 바로 바꿔 (말로만 하지 마):",
            "- make: 새 문제를 만들어 이 단원에 넣기 ('이런 문제 더', '변형 문제', '더 어렵게', '서술형처럼'). ask = 어떤 문제를 몇 개, 난이도까지 구체적으로. target = 들어갈 단계 checks | practice1 | practice2 | practice3 | deep (어려운 건 practice3이나 deep).",
            "- save: 방금 설명의 핵심을 이 단원 '내 자료'로 저장 ('이거 저장해 줘', '정리해서 넣어 줘'). points = 외울 핵심 3~8줄.",
            "- hard: 이 단원의 어려운 문제(실전 3·심화·실전 2)만 모은 새 돌다리.",
            "- wrongs: 이 단원 못 고친 오답 다시 풀기 버튼.",
            "요청이 없으면 actions는 빈 배열.",
          ].join("\n")
        : "actions는 빈 배열로 둬.",
    ].join("\n"),
    prompt: [
      `단원: ${pack.title} (${pack.book})`,
      `지금 화면:\n${topic.slice(0, 3000)}`,
      `교과서 근거:\n${ground.map((l) => `- ${l.text}${l.meaning ? ` (풀이: ${l.meaning})` : ""}`).join("\n").slice(0, 9000)}`,
      `대화:\n${turns
        .slice(-10)
        .map((t) => `${t.role === "me" ? "학생" : "선생님"}: ${t.text.slice(0, 1500)}`)
        .join("\n")}`,
      "선생님의 다음 답을 text에 써.",
    ].join("\n\n"),
    schema: SCHEMA,
    onText: onText && fieldStream("text", onText),
  });
  if (!res.ok) return { ok: false, reason: res.reason };

  const done: Done[] = [];
  const jobs: Job[] = [];
  for (const a of own ? (res.data.actions ?? []).slice(0, 3) : []) {
    if (a.type === "make") {
      const source = `지금 화면:\n${topic.slice(0, 2000)}\n\n교과서:\n${ground.map((l) => l.text).join("\n")}`.slice(0, 6000);
      jobs.push({ kind: "note", packId: pack.id, stage: (STAGES.includes(a.target as NoteStage) ? a.target : "practice2") as NoteStage, text: source, ask: String(a.ask ?? last).slice(0, 500), materialId: null });
    } else if (a.type === "save") {
      const points = (a.points ?? []).filter((p): p is string => typeof p === "string").map((p) => p.slice(0, 300)).slice(0, 10);
      if (points.length) {
        const { error } = await me.supabase.from("pack_notes").insert({ pack_id: pack.id, text: `미니 채팅 정리: ${last}`.slice(0, 6000), points, questions: [] });
        done.push(error ? { label: "저장하지 못했어요" } : { label: `📌 ${pack.title} 내 자료에 저장했어요` });
      }
    } else if (a.type === "hard") {
      const r = await composeMix(me, { title: `${pack.title} 어려운 문제`, packIds: [pack.id], pick: "hard", count: 30, hidden: [] });
      done.push(r.ok ? { label: `🪨 새 돌다리: ${r.title}`, href: `/study/${r.id}` } : { label: "모을 문제가 없었어요" });
    } else if (a.type === "wrongs") done.push({ label: `▶ ${pack.title} · 오답 다시 풀기`, href: `/study/${pack.id}?start=wrongs` });
  }
  return { ok: true, text: String(res.data.text ?? "").trim().slice(0, 5000) || "…다시 한 번 물어봐 줄래?", done, jobs };
}
