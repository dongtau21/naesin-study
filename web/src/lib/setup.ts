export const SETUP_STEPS = ["buddy", "privacy", "group", "key", "schedule", "exam", "level", "done"] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];

export type SetupState = { hasBuddy: boolean; privacyAck: boolean; groupOk: boolean; hasKey: boolean; hasSchedule: boolean; hasExam: boolean; hasLevels: boolean };

/** The first unfinished step. Computed from saved data, so closing the app mid-setup resumes right here. */
export function setupStep(s: SetupState): SetupStep {
  if (!s.hasBuddy) return "buddy";
  if (!s.privacyAck) return "privacy";
  if (!s.groupOk) return "group";
  if (!s.hasKey) return "key";
  if (!s.hasSchedule) return "schedule";
  if (!s.hasExam) return "exam";
  if (!s.hasLevels) return "level";
  return "done";
}

export const SUBJECTS = [
  { id: "english", name: "영어", color: "#FF9600" },
  { id: "korean_history", name: "한국사", color: "#CE82FF" },
  { id: "social", name: "사회", color: "#2EC4B6" },
  { id: "science", name: "과학", color: "#FFC800" },
] as const;
export type SubjectId = (typeof SUBJECTS)[number]["id"];

export const EXAM_NAMES = ["1학기 중간고사", "1학기 기말고사", "2학기 중간고사", "2학기 기말고사"] as const;
export type ExamName = (typeof EXAM_NAMES)[number];

const DAY_ENDS_AT_HOUR = 4;

/** Korean calendar date (YYYY-MM-DD) of "today" in the app's sense: before 4am still counts as yesterday. */
export function studyDate(now: Date): string {
  const kst = new Date(now.getTime() + 9 * 3600_000 - DAY_ENDS_AT_HOUR * 3600_000);
  return kst.toISOString().slice(0, 10);
}

/** Days until the exam: 0 on the day, 1 the day before. */
export function dday(examDate: string, now: Date): number {
  const today = Date.parse(`${studyDate(now)}T00:00:00Z`);
  const exam = Date.parse(`${examDate}T00:00:00Z`);
  return Math.round((exam - today) / 86_400_000);
}

/** Saved exam → what the top bar shows. Past exams show nothing (score entry comes later). */
export function examSummary(exam: { name: string; exam_date: string } | null, now: Date): { name: string; dday: number } | null {
  if (!exam) return null;
  const left = dday(exam.exam_date, now);
  return left < 0 ? null : { name: exam.name, dday: left };
}
