import type { NoteStage } from "@/lib/packs";
import { recordChange } from "@/lib/server/changes";
import { addNote } from "@/lib/server/packNotes";
import { packStages, packSteps } from "@/lib/packSteps";
import { getPack } from "@/lib/server/packs";
import { makeCram, materialSource } from "@/lib/server/projects";
import { apiUser, json } from "@/lib/server/session";
import { loadGroupKeys, loadMyKey } from "@/lib/server/aiKey";
import { generateJson, MODEL_MAIN } from "@/lib/server/gemini";
import { pageText, webSearch } from "@/lib/server/search";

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

  if (b.kind === "univ") {
    const ask = typeof b.ask === "string" ? b.ask.slice(0, 400) : "";
    const average = typeof b.average === "number" ? b.average : null;
    if (!ask) return json({ ok: false, reason: "invalid" });
    const [key, moreKeys] = await Promise.all([loadMyKey(me.supabase, me.userId), loadGroupKeys(me.supabase)]);
    // 무료 웹 검색 → 위쪽 3페이지 글 → AI가 숫자만 출처와 함께 정리 (지어내기 금지)
    const hits = await webSearch(`${ask} 학생부교과 입결 70% 컷`);
    if (!hits.length) return json({ ok: false, reason: "failed" });
    const pages = await Promise.all(hits.slice(0, 3).map((h) => pageText(h.url)));
    const sources = hits.map((h, i) => `[${i + 1}] ${h.title} (${h.url})\n요약: ${h.snippet}${pages[i] ? `\n본문: ${pages[i]}` : ""}`).join("\n\n");
    const res = await generateJson<{ text?: string; used?: number[] }>({
      key: key ?? "",
      moreKeys,
      model: MODEL_MAIN,
      fallback: true,
      pool: "material",
      thinking: "low",
      system: [
        "너는 한국 고등학생의 대학 입시 정보를 정리해 주는 도우미야. 아래 [번호] 검색 자료 안에 있는 숫자만 써. 자료에 없는 숫자는 절대 지어내지 말고 '자료에서 못 찾음'이라고 해.",
        "학생부교과 전형은 대학·학과·연도와 함께 70% 컷이나 평균 등급을 숫자로, 줄 끝에 [번호] 출처. 5~10줄.",
        "2025 고1부터 내신이 5등급제라 9등급제 입결과 바로 비교할 수 없다 — 대략적인 위치만 참고하라고 한 줄.",
        "형식: 마크다운 기호(#, *, 표) 없이 줄마다 '• ' 로 시작, 마지막에 한 줄 조언. 반말, 친근하게. used = 실제로 쓴 자료 번호.",
      ].join("\n"),
      prompt: `학생 요청: ${ask}${average ? `\n학생 평균 등급: ${average} (5등급제)` : ""}\n\n검색 자료:\n${sources}`.slice(0, 24000),
      schema: { type: "OBJECT", properties: { text: { type: "STRING" }, used: { type: "ARRAY", items: { type: "INTEGER" } } }, required: ["text"] },
    });
    if (!res.ok || !res.data.text) return json({ ok: false, reason: res.ok ? "failed" : res.reason });
    const used = (res.data.used ?? []).filter((n) => hits[n - 1]);
    const list = (used.length ? used.map((n) => hits[n - 1]) : hits.slice(0, 3)).map((h) => `• ${h.title} — ${h.url}`).join("\n");
    return json({ ok: true, text: `${res.data.text.trim()}\n\n출처:\n${list}\n\n학과별 50%·70% 컷·합격 가능성은 기록 → 성적·입시 → 대학 찾기에서 더 자세히 볼 수 있어요.`.slice(0, 4000) });
  }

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
