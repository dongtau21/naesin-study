import type { SupabaseClient } from "@supabase/supabase-js";
import type { PackLine } from "@/lib/packs";
import { loadGroupKeys, loadMyKey } from "./aiKey";
import { generateJson, MODEL_LITE, type AiFailure } from "./gemini";
import { getPack } from "./packs";

type Me = { supabase: SupabaseClient; userId: string };
export type ChatTurn = { role: "me" | "ai"; text: string };
export type PackChatResult = { ok: true; text: string } | { ok: false; reason: AiFailure | "notfound" };

const words = (t: string) => t.replace(/\[\[|\]\]/g, "").split(/[^0-9A-Za-z가-힣]+/).filter((w) => w.length >= 2);

/** The pack's 개념 문장 closest to what is on screen and what was asked — the tutor answers from these. */
function nearLines(lines: PackLine[], about: string, n = 8): PackLine[] {
  const want = new Set(words(about));
  return lines
    .map((l, i) => ({ l, i, s: words(`${l.text} ${l.cloze}`).filter((w) => want.has(w)).length }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, n)
    .sort((a, b) => a.i - b.i)
    .map((x) => x.l);
}

/**
 * 공부 화면의 미니 채팅: 지금 보고 있는 문제·개념(topic)을 알고, 그 팩의 교과서 문장 안에서 길고 친절하게 설명한다.
 * 아직 안 푼 문제면 정답을 바로 말하지 않고 생각할 길부터 알려 준다.
 */
export async function packChat(me: Me, packId: string, topic: string, turns: ChatTurn[]): Promise<PackChatResult> {
  const pack = getPack(packId);
  if (!pack) return { ok: false, reason: "notfound" };
  const [key, moreKeys] = await Promise.all([loadMyKey(me.supabase, me.userId), loadGroupKeys(me.supabase)]);
  const last = turns.filter((t) => t.role === "me").at(-1)?.text ?? "";
  const ground = nearLines(pack.lines, `${topic} ${last}`);
  const res = await generateJson<{ text?: string }>({
    key: key ?? "",
    moreKeys,
    model: MODEL_LITE,
    fallback: true,
    pool: "chat",
    system: [
      "너는 고등학생 내신 공부 앱 안의 과외 선생님이야. 학생이 공부하다가 막힌 걸 옆에서 바로 물어보는 미니 채팅이야.",
      "친근한 반말로, 하지만 설명은 성의 있게: 결론 → 왜 그런지(원인·흐름) → 헷갈리는 비슷한 개념과의 차이 → 시험에 어떻게 나오는지 순서로.",
      "아래 '교과서 근거' 안의 사실만 써. 근거에 없는 사실은 지어내지 말고 모르면 모른다고 해.",
      "'지금 화면'이 아직 안 푼 문제면 정답을 바로 말하지 말고 생각할 단서부터 줘. 학생이 정답을 달라고 하거나 이미 푼 문제면 정답과 보기별 이유를 다 설명해.",
      "마크다운 기호(#, *, 표)는 쓰지 말고 줄바꿈과 '•'만 써. 8~14줄 정도.",
    ].join("\n"),
    prompt: [
      `단원: ${pack.title} (${pack.book})`,
      `지금 화면:\n${topic.slice(0, 2500)}`,
      `교과서 근거:\n${ground.map((l) => `- ${l.text}${l.meaning ? ` (풀이: ${l.meaning})` : ""}`).join("\n").slice(0, 6000)}`,
      `대화:\n${turns
        .slice(-8)
        .map((t) => `${t.role === "me" ? "학생" : "선생님"}: ${t.text.slice(0, 1200)}`)
        .join("\n")}`,
      "선생님의 다음 답을 text에 써.",
    ].join("\n\n"),
    schema: { type: "object", properties: { text: { type: "string" } }, required: ["text"] },
  });
  if (!res.ok) return { ok: false, reason: res.reason };
  return { ok: true, text: String(res.data.text ?? "").trim().slice(0, 3000) || "…다시 한 번 물어봐 줄래?" };
}
