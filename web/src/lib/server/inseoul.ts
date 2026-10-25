// 인서울 41개 대학 2026학년도 입결 (교과 866 · 종합 1,517행): 어디가 9등급 50% 컷 + 5등급 환산(낙관·보수).
// 출처 = 유니브클래스 「5등급제 인서울 대학 입결 총정리」 (사용자가 무료로 받아 줌, 10-25). 만드는 법: tools/admission/make-inseoul.cjs
// AI 없이 바로 찾는다 (대학 찾기 · 관심 대학 · 수시 6장).
import data from "../../../content/admission/inseoul-2026.json";

export type InseoulKind = "교과" | "종합";
export type InseoulRow = { u: string; d: string; t: string; k: InseoulKind; g9: number; o: number; s: number };
export const INSEOUL_SOURCE: string = data.source;

const ROWS: InseoulRow[] = (data.rows as unknown as [string, string, string, InseoulKind, number, number, number][]).map(([u, d, t, k, g9, o, s]) => ({ u, d, t, k, g9, o, s }));

/** 띄어쓰기·'학교'를 빼고 비교 ("건국대학교" = "건국대", "서울 시립대" = "서울시립대") */
const norm = (x: string) => x.replace(/\s+/g, "").replace(/대학교/g, "대").toLowerCase();

/** 줄임말 → 자료집 이름 (앞부분만 맞으면 됨) */
const ALIAS: Record<string, string> = {
  연대: "연세대",
  고대: "고려대",
  성대: "성균관대",
  성균대: "성균관대",
  중대: "중앙대",
  외대: "한국외국어대",
  한국외대: "한국외국어대",
  한외대: "한국외국어대",
  시립대: "서울시립대",
  이대: "이화여자대",
  이화여대: "이화여자대",
  숙대: "숙명여자대",
  숙명여대: "숙명여자대",
  건대: "건국대",
  홍대: "홍익대",
  과기대: "서울과학기술대",
  서울과기대: "서울과학기술대",
  서울교대: "서울교육대",
  성신여대: "성신여자대",
  덕성여대: "덕성여자대",
  동덕여대: "동덕여자대",
  서울여대: "서울여자대",
  한체대: "한국체육대",
  한국체대: "한국체육대",
  감신대: "감리교신학대",
  장신대: "장로회신학대",
  추계예대: "추계예술대",
  가톨릭대: "가톨릭대",
  가톨릭의대: "가톨릭대",
  명지대: "명지대",
  상명대: "상명대",
  경기대: "경기대",
};
/** 학과 줄임말 */
const DEPT_ALIAS: Record<string, string> = { 컴공: "컴퓨터", 전전: "전자", 기공: "기계", 화공: "화학공", 신방: "미디어", 경영: "경영", 수교: "수학교육", 영교: "영어교육", 국교: "국어교육", 의대: "의예", 치대: "치의예", 한의대: "한의예", 약대: "약학" };

export const INSEOUL_UNIVS = [...new Set(ROWS.map((r) => r.u))];

/** 대학 이름이 이 자료에 있는 인서울 대학인지 (줄임말 포함) → 맞는 자료집 이름들 */
export function inseoulUnivs(q: string): string[] {
  const n = norm(q);
  if (!n) return [];
  const want = ALIAS[n] ? norm(ALIAS[n]) : n;
  return INSEOUL_UNIVS.filter((u) => norm(u).startsWith(want));
}

/**
 * 찾기: univ(대학, 줄임말 OK) · dept(학과 일부, 줄임말 OK) · kind(교과/종합). univ가 비면 학과로 41개 대학 전체에서.
 * 정렬: 대학을 골랐으면 그 대학 안에서 9등급 컷 순, 아니면 컷 순 (좋은 대학부터).
 */
export function searchInseoul(q: { univ?: string; dept?: string; kind?: InseoulKind | null }, limit = 200): InseoulRow[] {
  const univs = q.univ?.trim() ? inseoulUnivs(q.univ) : null;
  if (univs && !univs.length) return [];
  const d = norm(q.dept ?? "");
  const dept = DEPT_ALIAS[d] ? norm(DEPT_ALIAS[d]) : d;
  return ROWS.filter((r) => (!univs || univs.includes(r.u)) && (!q.kind || r.k === q.kind) && (!dept || norm(r.d).includes(dept)))
    .sort((a, b) => a.g9 - b.g9)
    .slice(0, limit);
}
