import type { NoteStage } from "@/lib/packs";
import { recordChange } from "@/lib/server/changes";
import { addNote } from "@/lib/server/packNotes";
import { packStages, packSteps } from "@/lib/packSteps";
import { getPack } from "@/lib/server/packs";
import { makeCram, materialSource } from "@/lib/server/projects";
import { apiUser, json } from "@/lib/server/session";

export const maxDuration = 300;

const STAGES: NoteStage[] = ["checks", "practice1", "practice2", "practice3", "deep"];
const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/.test(v);

/**
 * AI 어시스턴트가 정한 긴 일 하나를 한다 (채팅 답과 따로 불러서 시간 제한에 안 걸리게):
 * cram = 벼락치기 돌다리 만들기, note = 자료를 팩에 넣기 (사진은 장마다 하나씩 내 자료로).
 */
export async function POST(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const materialId = isId(b.materialId) ? b.materialId : null;
  const text = typeof b.text === "string" ? b.text.slice(0, 20000) : "";

  if (b.kind === "cram") {
    const res = await makeCram(me, {
      title: typeof b.title === "string" ? b.title.slice(0, 80) : "",
      goal: typeof b.goal === "string" ? b.goal.slice(0, 300) : "",
      deadline: typeof b.deadline === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.deadline) ? b.deadline : null,
      verbatim: b.verbatim === true,
      text,
      materialId,
    });
    if (!res.ok) return json(res);
    const label = `벼락치기 돌다리 · ${res.title}`;
    const href = `/study/${res.id}`;
    const id = await recordChange(me, { kind: "add", label, href, undo: { type: "deleteProject", id: res.id } });
    return json({ ok: true, href, label, kind: "add", id });
  }

  if (b.kind === "note" && typeof b.packId === "string" && getPack(b.packId)) {
    const stage = STAGES.includes(b.stage as NoteStage) ? (b.stage as NoteStage) : "checks";
    const ask = typeof b.ask === "string" ? b.ask.slice(0, 500) : "";
    const src = materialId ? await materialSource(me, materialId) : null;
    const photos = (src?.parts ?? []).flatMap((p) => ("inline" in p && p.inline.mime === "image/jpeg" ? [p.inline.base64] : []));
    let added = 0;
    let questions = 0;
    let reason = "";
    const noteIds: string[] = [];
    // 사진은 한 장씩 (한 장 = 내 자료 하나), 글자(PDF 글자·메시지)는 한 번에
    const inputs = [...photos.map((imageBase64) => ({ imageBase64 })), ...(src?.text || text ? [{ text: [text, src?.text ?? ""].filter(Boolean).join("\n\n").slice(0, 6000) }] : [])];
    for (const input of inputs.slice(0, 8)) {
      const r = await addNote(me, b.packId, { ...input, stage, ask });
      if (r.ok) {
        added++;
        questions += r.note.questions.length;
        noteIds.push(r.note.id);
      } else reason = r.reason;
    }
    if (!added) return json({ ok: false, reason: reason || "empty" });
    const pack = getPack(b.packId)!;
    // 넣은 단계의 돌로 바로 (이해 확인 / 실전 1·2·3 / 회독·심화)
    const name = { checks: "이해 확인", practice1: "실전 1단계", practice2: "실전 2단계", practice3: "실전 3단계", deep: "회독·내신 심화" }[stage];
    const k = packStages(packSteps(pack, true)).findIndex((st) => st.name === name);
    const href = `/study/${pack.id}${k >= 0 ? `?stage=${k}` : ""}`;
    const label = `${pack.title} · ${name}에 문제 ${questions}개`;
    const id = await recordChange(me, { kind: "note", label, href, undo: { type: "deleteNotes", ids: noteIds } });
    return json({ ok: true, href, label, kind: "note", id });
  }
  return json({ ok: false, reason: "invalid" }, 400);
}
