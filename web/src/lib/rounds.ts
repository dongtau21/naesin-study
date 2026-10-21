// 2·3회독 돌 (docs/superpowers/specs/2026-10-20-daily-plan-design.md 단계 2·3): 팩 하나의 1회독을 끝내면 그 팩의 회독 돌이 생긴다.
//   r2-<팩>-<n> = 2회독 (빠르게): 빈칸 회독 + 못 고친 오답 — 팩 돌 수의 30%
//   r3-<팩>-<n> = 3회독: 백지 복원 + 실전 3단계·심화 — 팩 돌 수의 20% (그 팩 2회독을 다 끝내면)
// 오늘 할 일 목록에서 그 과목의 1회독 돌 뒤에 줄을 선다. 내용은 서버가 만든다 (lib/server/reviewPacks.ts getRound).
import type { PackSummary } from "@/lib/server/packs";

export const ROUND_ID = /^r([23])-(.+)-(\d+)$/;
/** 그 팩의 회독 돌 개수 */
export const roundCount = (stones: number, round: 2 | 3) => Math.max(1, Math.round(stones * (round === 2 ? 0.3 : 0.2)));

/** 회독 돌: 1회독 팩처럼 생겼지만 돌이 하나고, after(앞 팩들)를 다 끝내야 열린다. */
export type RoundSummary = PackSummary & { round: 2 | 3; base: string; after: string[] };

export function roundPacks(packs: PackSummary[]): RoundSummary[] {
  const out: RoundSummary[] = [];
  for (const round of [2, 3] as const)
    for (const p of packs) {
      const n = roundCount(p.stages.length, round);
      const after = round === 2 ? [p.id] : Array.from({ length: roundCount(p.stages.length, 2) }, (_, i) => `r2-${p.id}-${i + 1}`);
      for (let i = 1; i <= n; i++)
        out.push({
          ...p,
          id: `r${round}-${p.id}-${i}`,
          title: `${round}회독 ${i}/${n} · ${p.title}`,
          order: p.order + round * 1000,
          stages: [{ name: round === 2 ? `2회독 · 빈칸 회독 + 오답 (${i}/${n})` : `3회독 · 백지 복원 + 실전·심화 (${i}/${n})`, key: `round${round}`, from: 0, to: 9999 }],
          round,
          base: p.id,
          after,
        });
    }
  return out;
}
