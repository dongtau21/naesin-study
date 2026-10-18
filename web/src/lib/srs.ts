/** Spaced repetition for review cards (simple SM-2-like growth). */

export type CardState = { interval_days: number; reps: number; lapses: number; stuck: boolean };

/** 복습 강도 (settings): looser = longer gaps, tighter = shorter. */
export const STRENGTH = { loose: 1.3, normal: 1, tight: 0.6 } as const;

const GROWTH = 2.5;
const STUCK_GROWTH = 1.6;

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/**
 * 알아 → the next gap grows (1 → 3 → 8 → 20 …); 몰라 → back tomorrow.
 * Before an exam nothing is scheduled past the day before it.
 */
export function review(card: CardState, known: boolean, today: string, examDate: string | null = null, strength: number = STRENGTH.normal) {
  let interval: number;
  if (!known) interval = 1;
  else if (card.reps === 0) interval = Math.max(1, Math.round(3 * strength));
  else interval = Math.max(card.interval_days + 1, Math.round(card.interval_days * (card.stuck ? STUCK_GROWTH : GROWTH) * strength));
  interval = Math.min(365, interval);
  let due = addDays(today, interval);
  if (examDate && examDate > today) {
    const last = addDays(examDate, -1);
    if (due > last) due = last;
  }
  return {
    interval_days: interval,
    due,
    reps: known ? card.reps + 1 : card.reps,
    lapses: known ? card.lapses : card.lapses + 1,
    stuck: card.stuck && !(known && card.reps >= 2),
  };
}
