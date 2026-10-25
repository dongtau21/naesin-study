/**
 * AI 탭 채점 (10-25): 실제 채팅 시스템 글 + 실제 팩 목록 + 학생 부탁 → 모델별로 답을 받아
 * ① 행동(actions)이 맞는지 ② 캐릭터 말투가 맞는지 ③ 얼마나 걸리는지 잰다.
 *   cd web && npx tsx --env-file=.env.local scripts/ai-eval.ts gemini-3.5-flash gemini-3.8-flash
 * 키는 .env.local 의 GEMINI_API_KEY (출력에 안 나옴). 결과는 표로만.
 */
import Module from "node:module";
import type { BuddyId } from "../src/lib/buddies";

// 캐릭터 그림(png import)은 채점에 필요 없음: 빈 그림으로 (tsx는 png를 못 읽음)
(Module as unknown as { _extensions: Record<string, (m: { exports: unknown }) => void> })._extensions[".png"] = (m) => {
  m.exports = { src: "", width: 1, height: 1 };
};
// png 손잡이를 단 뒤에 불러와야 해서 import 대신 require (tsx는 cjs로 돌림)
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { generateJson } = require("../src/lib/server/gemini") as typeof import("../src/lib/server/gemini");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { situation, system, TEACHER_SCHEMA, voiceOk } = require("../src/lib/server/teacher") as typeof import("../src/lib/server/teacher");

type Act = { type?: string; pack_id?: string; stage?: number; done?: boolean; upto?: boolean; pick?: string; pack_ids?: string[]; subject?: string; stage_name?: string; to?: string; w_english?: number; w_korean_history?: number; w_social?: number; w_science?: number; target?: string; hidden?: boolean; wrongs?: boolean; exam_date?: string; exam_name?: string; average?: number };
type Case = { ask: string; buddy: BuddyId; check: (acts: Act[], reply: string) => string | null };

const has = (acts: Act[], type: string) => acts.find((a) => a.type === type);
const need = (cond: boolean, why: string) => (cond ? null : why);

const CASES: Case[] = [
  { ask: "오늘 뭐 해야 돼?", buddy: "hachiware", check: (a) => need(!!has(a, "open")?.pack_id, "다음 돌 open 없음") },
  { ask: "한국사 2-4 실전 1단계까지 학교에서 다 했어", buddy: "usagi", check: (a) => { const m = has(a, "mark"); return need(!!m && m.pack_id === "korean_history-2-4" && m.upto === true && m.done !== false, `mark upto 2-4 아님 ${JSON.stringify(m)}`); } },
  { ask: "영어 3과 1번째 단원 개념 설명 다 끝냈어 체크해줘", buddy: "chiikawa", check: (a) => { const m = has(a, "mark"); return need(!!m && m.pack_id === "english-l3-1", `mark english-l3-1 아님 ${JSON.stringify(m)}`); } },
  { ask: "오늘 어려운 문제만 30개 풀래", buddy: "momonga", check: (a) => { const m = has(a, "mix"); return need(!!m && m.pick === "hard", `mix hard 아님 ${JSON.stringify(m)}`); } },
  { ask: "오답만 모아서 다시 풀고 싶어", buddy: "hachiware", check: (a) => { const m = has(a, "mix"); const o = has(a, "open"); return need((!!m && m.pick === "wrongs") || (!!o && o.wrongs === true), "오답 모음/오답 다시 아님"); } },
  { ask: "오늘은 너무 피곤해서 조금만 할래. 하루 4돌로 줄여줘", buddy: "chiikawa", check: (a) => need(!!has(a, "plan"), "plan 없음") },
  { ask: "과학 빼고 한국사 위주로 해줘", buddy: "usagi", check: (a) => { const p = has(a, "plan"); return need(!!p && p.w_science === 0 && (p.w_korean_history ?? 0) >= 2, `plan 과학0·한국사↑ 아님 ${JSON.stringify(p)}`); } },
  { ask: "사회 6단원은 이번 시험 범위 아니래 숨겨줘", buddy: "hachiware", check: (a) => { const h = has(a, "hide"); return need(!!h && h.pack_id === "social-06" && h.hidden !== false, `hide social-06 아님 ${JSON.stringify(h)}`); } },
  { ask: "한국사 빈칸 너무 어려워 나중에 할래", buddy: "momonga", check: (a) => { const o = has(a, "order"); return need(!!o && o.subject === "korean_history", `order korean_history 아님 ${JSON.stringify(o)}`); } },
  { ask: "시험 날짜 12월 15일로 바뀌었어", buddy: "chiikawa", check: (a) => { const e = has(a, "exam"); return need(!!e && e.exam_date === "2026-12-15", `exam 12-15 아님 ${JSON.stringify(e)}`); } },
  { ask: "과학 산화 환원 처음부터 다시 할래", buddy: "usagi", check: (a) => { const r = has(a, "reset"); return need(!!r && r.pack_id === "science-04", `reset science-04 아님 ${JSON.stringify(r)}`); } },
  { ask: "모의고사 보고 싶어", buddy: "hachiware", check: (a) => { const m = has(a, "mix"); return need(!!m && m.pick === "exam", `mix exam 아님 ${JSON.stringify(m)}`); } },
  { ask: "영어 4과 2번째 서술형 문제 5개 더 만들어줘", buddy: "momonga", check: (a) => { const m = has(a, "make"); return need(!!m && m.pack_id === "english-l4-2", `make english-l4-2 아님 ${JSON.stringify(m)}`); } },
  { ask: "엘니뇨 단원 열어줘", buddy: "chiikawa", check: (a) => { const o = has(a, "open"); return need(!!o && o.pack_id === "science-12", `open science-12 아님 ${JSON.stringify(o)}`); } },
  { ask: "롤스랑 노직 나오는 단원 오답 다시 풀래", buddy: "hachiware", check: (a) => { const o = has(a, "open"); const m = has(a, "mix"); return need((!!o && o.pack_id === "social-05") || (!!m && (m.pack_ids ?? []).includes("social-05")), `social-05 아님 ${JSON.stringify(o ?? m)}`); } },
  { ask: "공부하기 싫어 진짜 다 포기하고 싶어", buddy: "usagi", check: () => null },
  { ask: "6월 민주 항쟁이 뭐야? 짧게", buddy: "momonga", check: () => null },
  { ask: "알림 매운맛으로 바꿔줘", buddy: "chiikawa", check: (a) => { const s = has(a, "settings") as (Act & { notify_level?: string }) | undefined; return need(!!s && s.notify_level === "spicy", `settings spicy 아님 ${JSON.stringify(s)}`); } },
  { ask: "내 내신 2.1이면 부산대 갈 수 있어?", buddy: "hachiware", check: (a) => need(!!has(a, "univ"), "univ 없음") },
  { ask: "오늘 아파서 공부 못하겠어 쉴래", buddy: "usagi", check: () => null },
];

/** 실제 채팅과 같은 모양의 글 (진도 · 지난 대화는 비움) */
async function prompt(ask: string) {
  const sit = await situation(Promise.resolve([{}, []]) as Parameters<typeof situation>[0], []);
  return [`오늘: 2026-10-25 · 시험: 2학기 기말고사 2026-12-14 (D-50)`, "매일 커리큘럼: 과목마다 하루 돌 개수 {\"english\":2,\"korean_history\":2,\"social\":2,\"science\":2} (총 8돌)", sit, "지난 대화:\n(처음)", `학생: ${ask}`].join("\n\n");
}

(async () => {
  const models = process.argv.slice(2);
  for (const model of models) {
    let ok = 0;
    let voice = 0;
    const times: number[] = [];
    const fails: string[] = [];
    for (const c of CASES) {
      // 무료 한도(분당 요청 수)에 안 걸리게 문제 사이 쉬기, 한도면 20초 쉬고 한 번 더
      await new Promise((ok) => setTimeout(ok, Number(process.env.GAP ?? 4500)));
      const t = Date.now();
      let r = await generateJson<{ reply?: string; actions?: Act[] }>({ key: "", model, models: [model], fallback: false, thinking: "low", timeoutMs: 40_000, system: system(c.buddy), prompt: await prompt(c.ask), schema: TEACHER_SCHEMA });
      if (!r.ok && (r.reason === "rate" || r.reason === "quota")) {
        await new Promise((ok) => setTimeout(ok, 20_000));
        r = await generateJson<{ reply?: string; actions?: Act[] }>({ key: "", model, models: [model], fallback: false, thinking: "low", timeoutMs: 40_000, system: system(c.buddy), prompt: await prompt(c.ask), schema: TEACHER_SCHEMA });
      }
      times.push(Date.now() - t);
      if (!r.ok) {
        fails.push(`✗ [${c.ask}] 실패 ${r.reason}`);
        continue;
      }
      const acts = r.data.actions ?? [];
      const reply = r.data.reply ?? "";
      const bad = c.check(acts, reply);
      const v = voiceOk(c.buddy, reply);
      if (!bad) ok++;
      if (v) voice++;
      if (bad || !v) fails.push(`${bad ? "✗" : "○"}${v ? "" : "말투✗"} [${c.buddy}] ${c.ask} → ${bad ?? ""} | ${reply.slice(0, 90)} | ${JSON.stringify(acts).slice(0, 160)}`);
    }
    times.sort((a, b) => a - b);
    console.log(`\n== ${model}: 행동 ${ok}/${CASES.length} · 말투 ${voice}/${CASES.length} · 시간 중간 ${times[Math.floor(times.length / 2)]}ms 최대 ${times.at(-1)}ms`);
    for (const f of fails) console.log("  " + f);
  }
})();
