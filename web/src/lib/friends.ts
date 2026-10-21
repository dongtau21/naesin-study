// What friends see of each other (shared by the friends screen and the server).

export type Friend = {
  id: string;
  name: string;
  is_me: boolean;
  streak: number;
  today_minutes: number;
  finished: boolean;
  week_answers: number;
  week_minutes: number;
  week_correct: number;
  poked_today: boolean;
};

/** 같이 하는 주간 퀘스트: problems solved together this week (100 a person). */
export const QUEST_PER_PERSON = 100;

/** 대결 점수 = 공부 분 + 맞힌 문제 × 2. 돌 하나 ≈ 12분 + 맞힌 문제 8개 × 2 = 28점 → 이만큼 뒤지면 돌 몇 개면 따라잡나 */
export const POINTS_PER_STONE = 28;
export const catchUpStones = (gap: number) => (gap > 0 ? Math.ceil(gap / POINTS_PER_STONE) : 0);
