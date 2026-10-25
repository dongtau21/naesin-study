/** 입시 센터 메뉴 (홈 목록 · 머리 제목 · ?tab= 바로 열기) */
export type Tab = "home" | "calc" | "univ" | "susi" | "jeongsi" | "likes" | "six" | "interview" | "explore";
/** 메뉴를 열 때 잠깐 보여 주는 준비 단계 (바이브온식 "분석 준비 중") */
export const PREP: Record<Exclude<Tab, "home">, string[]> = {
  univ: ["입학처 입결 자료 연결", "내 성적 9등급 환산", "합격 예측 모델 준비"],
  likes: ["관심 대학 불러오기", "내 성적으로 다시 계산", "판정 색 칠하기"],
  six: ["관심 대학 불러오기", "판정별로 나누기", "6장 균형 맞추기"],
  calc: ["학기별 성적 불러오기", "5등급 · 9등급 환산 준비"],
  susi: ["지난 리포트 불러오기", "학종 평가 기준 준비", "역량 분석 준비"],
  jeongsi: ["모의고사 성적표 준비", "배치 자료 연결", "칸수 계산 준비"],
  interview: ["지난 연습 기록 불러오기", "생기부 리포트 연결", "마이크 준비"],
  explore: ["생기부 문장 불러오기", "탐구 방식 8가지 준비", "저장한 주제 불러오기"],
};
export const TOOLS: { id: Exclude<Tab, "home">; name: string; icon: string; line: string }[] = [
  { id: "univ", name: "대학 찾기", icon: "🎓", line: "입학처 입결로 합격 가능성까지" },
  { id: "likes", name: "관심 대학", icon: "⭐", line: "색으로 보는 내 합격 가능성" },
  { id: "six", name: "수시 6장", icon: "🗂️", line: "관심 대학으로 안정 · 적정 · 소신 6장 짜기" },
  { id: "calc", name: "내 성적", icon: "📊", line: "학기별 등급 넣고 5등급 · 9등급 평균" },
  { id: "susi", name: "생기부 리포트", icon: "📒", line: "생기부 올리면 유형 · 역량 · AI 점수까지" },
  { id: "explore", name: "탐구 설계", icon: "🔬", line: "내 생기부 문장에서 세특 주제 · 목차 · 흔한 정도까지" },
  { id: "interview", name: "면접 연습", icon: "🎙️", line: "내 생기부로 나올 질문 · 말로 답하면 AI 면접관 점수" },
  { id: "jeongsi", name: "정시 예측", icon: "📝", line: "모의고사 백분위로 가 · 나 · 다군 칸수까지" },
];
