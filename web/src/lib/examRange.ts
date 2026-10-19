import type { PackSubject } from "@/lib/packs";

/** 2학기 기말 출제 범위 (시험 시작 2026-12-14), written as the user gave it. Shown on top of each subject's path. */
export const EXAM_START = "2026-12-14";
export const EXAM_RANGE: Record<PackSubject, string> = {
  english: "공통영어2 Lesson 3 Our Heritage · Lesson 4 Good for All of Us (본문 전부 + 분석 자료)",
  korean_history: "한국사2 Ⅱ 대한민국의 발전(교과서 64쪽~) · Ⅲ 오늘날의 대한민국(112쪽~)",
  social: "통합사회2 중간고사 범위(경제 단원 · 정의의 의미와 기준 · 세계의 인구와 인구 문제까지)를 뺀 전부",
  science: "통합과학2 전체 — 중간고사 범위(1-1, 1-2 산화·환원까지, 2-2)는 가볍게 나와요",
};
