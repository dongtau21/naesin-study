// 매일 복습 돌다리 (docs/superpowers/specs/2026-10-20-daily-plan-design.md): 그날 진도 기록으로 서버가 만든다 (AI 0번).
//   r-spaced-<날짜> = 🔁 기억 지키기: 끝낸 지 1·3·7·14일 된 개념 돌의 문장을 다시 가린다 (없으면 가장 오래된 것)
//   r-today-<날짜>  = 오늘 꺼 복습: 오늘 끝낸 개념 돌의 핵심 문장 + 오늘 틀린 문제 (+ 원하면 AI 액기스 정리)
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Pack, PackLine, PackQuestion } from "@/lib/packs";
import { SPACED_DAYS, spacedDue } from "@/lib/plan";
import { blankQuestions, openWrongs, stageLines, type QuizKey } from "@/lib/packSteps";
import { listProgress } from "./packProgress";
import { getPack } from "./packs";
import { blankPack } from "./projects";

type Me = { supabase: SupabaseClient; userId: string };
type Progress = { doneAt?: Record<string, string>; results?: { key: QuizKey; i: number; ok: boolean; given: string }[]; left?: never[]; t?: number };

export const REVIEW_ID = /^r-(spaced|today)-(\d{4}-\d{2}-\d{2})$/;
const blanks = (l: PackLine) => (l.cloze.match(/\[\[/g) ?? []).length;

function wrongQuestions(pack: Pack, p: Progress): PackQuestion[] {
  const list: Record<string, PackQuestion[]> = { checks: pack.checks, practice1: pack.practice1, practice2: pack.practice2, practice3: pack.practice3, deep: pack.deep.questions };
  return openWrongs(p as Parameters<typeof openWrongs>[0]).flatMap((r) => {
    const q = list[r.key]?.[r.i];
    return q ? [{ ...q, source: [pack.title, q.source].filter(Boolean).join(" · ") } as PackQuestion] : [];
  });
}

export async function getReview(me: Me, id: string): Promise<Pack | null> {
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
  // 오늘 복습엔 오늘 손댄 팩의 못 고친 오답도
  if (kind === "today") for (const [packId, p] of Object.entries(progress)) if (p?.t && new Date(p.t).toISOString().slice(0, 10) >= day && getPack(packId)) touched.add(packId);
  const wrongs = [...touched].flatMap((pid) => wrongQuestions(getPack(pid)!, progress[pid] ?? {})).slice(0, kind === "spaced" ? 5 : 12);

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
