// "범위 끝!" 뒤 복습 사이클 (feature-tree 매일 커리큘럼, curriculum-v2 "2주~1주 전체 복습 · 1주 전 액기스"):
// 한 과목의 1·2·3회독 돌을 다 끝내면 그 과목 칸에 복습 사이클 돌이 줄을 선다 — 오답 총정리 → 빈칸 회독 → 실전 다시 → 섞은 모의고사 → 직전 액기스, 반복.
//   rc-<과목>-<n> : n번째 사이클 돌 (종류 = (n-1) % 5). 내용은 서버가 그날 진도로 만든다 (lib/server/reviewPacks.ts getCycle), AI 0번.
import type { PackSubject } from "@/lib/packs";
import type { PackSummary } from "@/lib/server/packs";

export const CYCLE_ID = /^rc-(english|korean_history|social|science)-(\d+)$/;
export const CYCLE_KINDS = ["wrongs", "blank", "hard", "mock", "essence"] as const;
export type CycleKind = (typeof CYCLE_KINDS)[number];
export const CYCLE_NAME: Record<CycleKind, string> = { wrongs: "오답 총정리", blank: "빈칸 회독", hard: "실전 다시", mock: "섞은 모의고사", essence: "직전 액기스" };
/** 과목마다 미리 줄 세워 두는 사이클 돌 수 (하루 8돌이어도 12일 넘게, 보통 50일) */
export const CYCLE_LEN = 100;

export const cycleKind = (n: number): CycleKind => CYCLE_KINDS[(Math.max(1, n) - 1) % CYCLE_KINDS.length];
export const cycleRound = (n: number) => Math.ceil(Math.max(1, n) / CYCLE_KINDS.length);

export type CycleSummary = PackSummary & { cycle: CycleKind; after: string[] };

/**
 * 과목마다 사이클 돌 CYCLE_LEN개. after = 그 과목의 모든 팩 + 회독 돌 → 다 끝내야 열린다 (queues가 막아 줌).
 * all = 1회독 팩 + 회독 돌 (withRounds 결과).
 */
export function cyclePacks(all: (PackSummary & { round?: 2 | 3 })[]): CycleSummary[] {
  const out: CycleSummary[] = [];
  const subjects = [...new Set(all.map((p) => p.subject))] as PackSubject[];
  for (const subject of subjects) {
    const mine = all.filter((p) => p.subject === subject);
    const base = mine.find((p) => !p.round) ?? mine[0];
    const after = mine.map((p) => p.id);
    for (let n = 1; n <= CYCLE_LEN; n++) {
      const kind = cycleKind(n);
      out.push({
        ...base,
        id: `rc-${subject}-${n}`,
        title: `복습 사이클 ${cycleRound(n)}바퀴 · ${CYCLE_NAME[kind]}`,
        order: 9000 + n,
        lines: 0,
        questions: 0,
        stages: [{ name: `🔁 ${CYCLE_NAME[kind]} (${cycleRound(n)}바퀴)`, key: `cycle-${kind}`, from: 0, to: 9999 }],
        cycle: kind,
        after,
      });
    }
  }
  return out;
}

/** 같은 씨앗이면 늘 같은 순서로 섞기 (사이클마다 다른 문제가 앞에 오게) */
export function seeded<T>(list: T[], seed: string): T[] {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    h = (Math.imul(h, 1103515245) + 12345) >>> 0;
    const j = h % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
