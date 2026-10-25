/** 입시 센터 메뉴 (홈 목록 · 머리 제목 · ?tab= 바로 열기) */
export type Tab = "home" | "calc" | "univ" | "susi" | "jeongsi" | "likes" | "six";
export const TOOLS: { id: Exclude<Tab, "home">; name: string; icon: string; line: string }[] = [
  { id: "univ", name: "대학 찾기", icon: "🎓", line: "입학처 입결로 합격 가능성까지" },
  { id: "likes", name: "관심 대학", icon: "⭐", line: "색으로 보는 내 합격 가능성" },
  { id: "six", name: "수시 6장", icon: "🗂️", line: "관심 대학으로 안정 · 적정 · 소신 6장 짜기" },
  { id: "calc", name: "내 성적", icon: "📊", line: "학기별 등급 넣고 5등급 · 9등급 평균" },
  { id: "susi", name: "생기부 리포트", icon: "📒", line: "생기부 올리면 유형 · 역량 · AI 점수까지" },
  { id: "jeongsi", name: "정시 예측", icon: "📝", line: "모의고사 백분위로 가 · 나 · 다군 칸수까지" },
];
