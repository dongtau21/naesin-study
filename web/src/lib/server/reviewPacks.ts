// 매일 복습 돌다리 (docs/superpowers/specs/2026-10-20-daily-plan-design.md): 그날 진도 기록으로 서버가 만든다 (AI 0번).
//   r-spaced-<날짜> = 🔁 기억 지키기: 끝낸 지 1·3·7·14일 된 개념 돌의 문장을 다시 가린다 (없으면 가장 오래된 것)
//   r-today-<날짜>  = 오늘 꺼 복습: 오늘 끝낸 개념 돌의 핵심 문장 + 오늘 틀린 문제 (+ 원하면 AI 액기스 정리)
//   r2-<팩>-<n>, r3-<팩>-<n> = 2·3회독 돌 (lib/rounds.ts): 팩 문장을 n등분해서 2회독 = 빈칸 회독 + 못 고친 오답, 3회독 = 백지 복원 + 실전 3단계·심화
//   rc-<과목>-<n> = 범위 끝 뒤 복습 사이클 돌 (lib/cycle.ts): 오답 총정리 → 빈칸 회독 → 실전 다시 → 섞은 모의고사 → 직전 액기스, 반복
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Pack, PackLine, PackQuestion } from "@/lib/packs";
import { CYCLE_ID, CYCLE_NAME, cycleKind, cycleRound, seeded } from "@/lib/cycle";
import type { PackSubject } from "@/lib/packs";
import { SPACED_DAYS, spacedDue } from "@/lib/plan";
import { loadPrefs } from "@/lib/prefs";
import { blankQuestions, openWrongs, packStages, packSteps, stageLines, type QuizKey } from "@/lib/packSteps";
import { ROUND_ID, roundCount } from "@/lib/rounds";
import { listProgress } from "./packProgress";
import { getPack, listPacks } from "./packs";
import { blankPack } from "./projects";

type Me = { supabase: SupabaseClient; userId: string };
type Progress = { doneAt?: Record<string, string>; results?: { key: QuizKey; i: number; ok: boolean; given: string }[]; left?: never[]; t?: number };

export const REVIEW_ID = /^r-(spaced|today)-(\d{4}-\d{2}-\d{2})$/;
/** 서버가 만드는 복습 돌 전부 (기억 지키기·오늘 복습·2·3회독) — 진도 저장·기록이 받아 준다 */
export const isReviewId = (id: string) => REVIEW_ID.test(id) || CYCLE_ID.test(id) || (ROUND_ID.test(id) && !!getPack(ROUND_ID.exec(id)![2]));
const chunk = <T,>(list: T[], n: number, i: number) => list.slice(Math.floor((list.length * (i - 1)) / n), Math.floor((list.length * i) / n));

/** 2·3회독 돌 하나: 팩 문장 i/n 조각 + (2회독) 빈칸·못 고친 오답 / (3회독) 백지 복원·실전 3단계·심화 조각 */
async function getRound(me: Me, id: string): Promise<Pack | null> {
  const m = ROUND_ID.exec(id);
  const base = m ? getPack(m[2]) : null;
  if (!m || !base) return null;
  const round = Number(m[1]) as 2 | 3;
  const stones = packStages(packSteps(base)).length;
  const n = roundCount(stones, round);
  const i = Math.max(1, Math.min(n, Number(m[3])));
  const lines = chunk(base.lines, n, i).map((l, j) => (j === 0 ? { ...l, heading: `${base.title} · ${round}회독 ${i}/${n}` } : l));
  const pack = blankPack(id, base.subject, `${round}회독 ${i}/${n} · ${base.title}`);
  pack.lines = lines;
  if (round === 2) {
    const progress = ((await listProgress(me)) as Record<string, Progress>)[base.id] ?? {};
    pack.checks = [...blankQuestions(lines, base.lines, 12), ...chunk(wrongQuestions(base, progress), n, i)];
  } else pack.checks = [...chunk(base.practice3, n, i), ...chunk(base.deep.questions, n, i)].map((q) => ({ ...q, source: [base.title, q.source].filter(Boolean).join(" · ") }) as PackQuestion);
  pack.keys = round === 2 ? chunk(base.keys, n, i) : [];
  pack.cram = {
    kind: "review",
    verbatim: round === 3,
    goal: round === 2 ? "2회독: 빈칸 회독 + 아직 못 고친 오답만 빠르게. 1회독 때 헷갈린 데를 다시 잡아요." : "3회독: 문장을 백지에서 다시 세우고, 실전 3단계·심화로 마무리해요.",
  };
  return pack;
}
const blanks = (l: PackLine) => (l.cloze.match(/\[\[/g) ?? []).length;

/**
 * 틀린 문제 다시 낼 때 (원 §7 변형 재출제): 객관식은 보기 순서를 섞어(정답 번호도 바뀜) 번호를 외워서 맞히지 못하게.
 * 같은 날·같은 문제면 늘 같은 순서.
 */
export function variantOf(q: PackQuestion, seed: string): PackQuestion {
  if (q.type !== "choice" || q.choices.length < 3) return q;
  let h = 7;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const order = q.choices.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    h = (h * 1103515245 + 12345) >>> 0;
    const j = h % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  // ㄱㄴㄷ 조합 보기(①ㄱ ②ㄴ …)는 순서가 의미라 그대로
  if (q.choices.every((c) => /^[ㄱ-ㅎ](, [ㄱ-ㅎ])*$/.test(c))) return q;
  return { ...q, choices: order.map((i) => q.choices[i]), answer: order.indexOf(q.answer), explanation: `[다시 · 보기 순서 바뀜] ${q.explanation.replace(/^정답 [①-⑤]/, `정답 ${"①②③④⑤"[order.indexOf(q.answer)]}`)}` };
}

function wrongQuestions(pack: Pack, p: Progress, seed = ""): PackQuestion[] {
  const list: Record<string, PackQuestion[]> = { checks: pack.checks, practice1: pack.practice1, practice2: pack.practice2, practice3: pack.practice3, deep: pack.deep.questions };
  return openWrongs(p as Parameters<typeof openWrongs>[0]).flatMap((r) => {
    const q = list[r.key]?.[r.i];
    if (!q) return [];
    const tagged = { ...q, source: [pack.title, q.source].filter(Boolean).join(" · ") } as PackQuestion;
    return [seed ? variantOf(tagged, `${seed}:${r.key}:${r.i}`) : tagged];
  });
}

/**
 * 복습 사이클 돌 하나 (그 과목 범위 안 팩 전부에서, n마다 다른 문제가 앞에 오게 섞음 · 객관식은 보기 순서도 바꿈):
 *  wrongs  오답 총정리: 아직 못 고친 오답 전부 (모자라면 실전 2단계로 채움)
 *  blank   빈칸 회독: 빈칸 많은 문장 30개 (바퀴마다 다른 30개) + 빈칸 문제
 *  hard    실전 다시: 실전 3단계 · 심화 20문제
 *  mock    섞은 모의고사: 단원마다 고르게 25문제
 *  essence 직전 액기스: 단원마다 핵심 문장 2개 + 핵심 개념 + 빈칸 10 (+ AI 액기스 정리 버튼)
 */
async function getCycle(me: Me, id: string): Promise<Pack | null> {
  const m = CYCLE_ID.exec(id);
  if (!m) return null;
  const subject = m[1] as PackSubject;
  const n = Number(m[2]);
  const kind = cycleKind(n);
  const hidden = (await loadPrefs(me.supabase).catch(() => null))?.hidden ?? [];
  const packs = listPacks(subject)
    .filter((p) => !hidden.includes(p.id))
    .map((p) => getPack(p.id)!)
    .filter(Boolean);
  if (!packs.length) return null;
  const seed = `${id}`;
  const tag = (p: Pack, q: PackQuestion) => ({ ...q, source: [p.title, q.source].filter(Boolean).join(" · ") }) as PackQuestion;
  const pack = blankPack(id, subject, `복습 사이클 ${cycleRound(n)}바퀴 · ${CYCLE_NAME[kind]}`);
  const pool = packs.flatMap((p) => p.lines);
  if (kind === "wrongs") {
    const progress = (await listProgress(me)) as Record<string, Progress>;
    const wrong = packs.flatMap((p) => wrongQuestions(p, progress[p.id] ?? {}, seed));
    const fill = seeded(
      packs.flatMap((p) => p.practice2.map((q) => tag(p, q))),
      seed,
    ).slice(0, Math.max(0, 15 - wrong.length));
    pack.checks = [...wrong.slice(0, 40), ...fill.map((q, i) => variantOf(q, `${seed}:f${i}`))];
  } else if (kind === "blank") {
    const ranked = pool.map((l, i) => ({ l, i })).filter(({ l }) => blanks(l) > 0);
    const start = ((cycleRound(n) - 1) * 30) % Math.max(1, ranked.length);
    const pick = [...ranked.slice(start), ...ranked.slice(0, start)].slice(0, 30).sort((a, b) => a.i - b.i);
    pack.lines = pick.map(({ l }) => l);
    pack.checks = blankQuestions(pack.lines, pool, 15);
  } else if (kind === "hard") {
    pack.checks = seeded(
      packs.flatMap((p) => [...p.practice3, ...p.deep.questions].map((q) => tag(p, q))),
      seed,
    )
      .slice(0, 20)
      .map((q, i) => variantOf(q, `${seed}:${i}`));
  } else if (kind === "mock") {
    // 단원마다 돌아가며 한 문제씩 (한 단원에 몰리지 않게)
    const lists = packs.map((p) => seeded([...p.checks, ...p.practice1, ...p.practice2, ...p.practice3, ...p.deep.questions].map((q) => tag(p, q)), `${seed}:${p.id}`));
    const out: PackQuestion[] = [];
    for (let i = 0; out.length < 25 && lists.some((l) => l.length > i); i++) for (const l of lists) if (l[i] && out.length < 25) out.push(l[i]);
    pack.checks = out.map((q, i) => variantOf(q, `${seed}:${i}`));
  } else {
    pack.lines = packs.flatMap((p) =>
      p.lines
        .map((l, i) => ({ l, i }))
        .sort((a, b) => blanks(b.l) - blanks(a.l))
        .slice(0, 2)
        .sort((a, b) => a.i - b.i)
        .map(({ l }, j) => (j === 0 ? { ...l, heading: p.title } : l)),
    );
    pack.keys = packs.flatMap((p) => p.keys.slice(0, 2)).slice(0, 30);
    pack.checks = blankQuestions(pack.lines, pool, 10);
  }
  pack.cram = {
    kind: "review",
    essence: kind === "essence",
    goal: {
      wrongs: "범위 끝! 지금까지 못 고친 오답을 한 번에 정리해요. 맞히면 오답 노트에서 빠져요.",
      blank: "범위 전체 빈칸 회독: 외울 게 많은 문장부터 빠르게. 바퀴마다 다른 문장이 나와요.",
      hard: "실전 다시: 실전 3단계 · 심화만 골랐어요. 보기 순서가 바뀌어 있어요.",
      mock: "섞은 모의고사: 단원마다 고르게 25문제. 시험처럼 한 번에 풀어 봐요.",
      essence: "직전 액기스: 단원마다 꼭 나오는 문장만. 시험 전날 이것만 봐도 돼요.",
    }[kind],
  };
  return pack;
}

export async function getReview(me: Me, id: string): Promise<Pack | null> {
  if (ROUND_ID.test(id)) return getRound(me, id);
  if (CYCLE_ID.test(id)) return getCycle(me, id);
  const m = REVIEW_ID.exec(id);
  if (!m) return null;
  const [, kind, day] = m;
  const progress = (await listProgress(me)) as Record<string, Progress>;
  const doneAt: Record<string, Record<string, string>> = {};
  for (const [packId, p] of Object.entries(progress)) if (p?.doneAt && getPack(packId)) doneAt[packId] = p.doneAt;

  let picks: { packId: string; key: string }[];
  if (kind === "spaced") {
    picks = spacedDue(doneAt, day);
    // 오늘 딱 맞는 게 없으면: 끝낸 지 가장 오래된 개념 돌 3개 (그래도 하루 한 번은 옛날 걸 꺼낸다)
    if (!picks.length)
      picks = Object.entries(doneAt)
        .flatMap(([packId, map]) => Object.entries(map).filter(([key, d]) => key.startsWith("개념") && d < day).map(([key, d]) => ({ packId, key, d })))
        .sort((a, b) => a.d.localeCompare(b.d))
        .slice(0, 3);
  } else picks = Object.entries(doneAt).flatMap(([packId, map]) => Object.entries(map).filter(([key, d]) => d === day && key.startsWith("개념")).map(([key]) => ({ packId, key })));

  // 돌마다 빈칸이 많은(외울 게 많은) 문장부터: 기억 지키기는 돌당 4문장, 오늘 복습은 돌당 8문장
  const lines: PackLine[] = [];
  const pool: PackLine[] = [];
  const touched = new Set<string>();
  for (const { packId, key } of picks) {
    const pack = getPack(packId)!;
    touched.add(packId);
    const own = stageLines(pack, key);
    pool.push(...pack.lines);
    const best = own
      .map((l, i) => ({ l, i }))
      .sort((a, b) => blanks(b.l) - blanks(a.l))
      .slice(0, kind === "spaced" ? 4 : 8)
      .sort((a, b) => a.i - b.i)
      .map(({ l }, j) => (j === 0 ? { ...l, heading: `${pack.title} · ${key.replace(/^개념:/, "")}` } : l));
    lines.push(...best);
  }
  // 오늘 복습엔 오늘 손댄 팩의 못 고친 오답도, 기억 지키기엔 1·3일 전에 손댄 팩의 못 고친 오답도 (다음 날·3일 뒤 다시)
  const touchedOn = (p: Progress) => (p?.t ? new Date(p.t + 9 * 3600_000 - 4 * 3600_000).toISOString().slice(0, 10) : "");
  const back = (n: number) => new Date(Date.parse(`${day}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
  for (const [packId, p] of Object.entries(progress)) {
    if (!getPack(packId)) continue;
    const on = touchedOn(p);
    if (kind === "today" ? on >= day : on === back(1) || on === back(3)) touched.add(packId);
  }
  const wrongs = [...touched].flatMap((pid) => wrongQuestions(getPack(pid)!, progress[pid] ?? {}, day)).slice(0, kind === "spaced" ? 8 : 12);

  const first = getPack(picks[0]?.packId ?? [...touched][0] ?? "");
  const pack = blankPack(id, first?.subject ?? "korean_history", kind === "spaced" ? "🔁 기억 지키기" : "📚 오늘 꺼 복습");
  pack.lines = lines.slice(0, kind === "spaced" ? 20 : 40);
  pack.checks = [...blankQuestions(pack.lines, pool.length ? pool : pack.lines, kind === "spaced" ? 10 : 14), ...wrongs];
  pack.keys = [...touched].flatMap((pid) => getPack(pid)!.keys).slice(0, kind === "spaced" ? 0 : 20);
  pack.cram = {
    kind: "review",
    essence: kind === "today",
    goal:
      kind === "spaced"
        ? `끝낸 지 ${SPACED_DAYS.join("·")}일 된 개념을 다시 가려요. 잊기 직전에 꺼내면 오래 가요. (5분)`
        : lines.length || wrongs.length
          ? "오늘 배운 핵심 문장 + 오늘 틀린 문제만 빠르게. 자기 전에 한 번 더 보면 내일 기억이 달라요."
          : "오늘 끝낸 개념 돌이 아직 없어요. 돌 하나 끝내고 오면 여기 채워져요.",
  };
  return pack;
}
