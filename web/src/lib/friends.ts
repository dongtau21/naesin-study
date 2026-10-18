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
