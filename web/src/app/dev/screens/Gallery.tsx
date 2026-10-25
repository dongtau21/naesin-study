"use client";

import type { ReactNode } from "react";
import { ShopScreen } from "@/app/(app)/shop/ShopScreen";
import { AdmissionScreen } from "@/app/(app)/admission/AdmissionScreen";
import { RestScreen } from "@/app/(app)/rest/RestScreen";
import { TourScreen } from "@/app/(app)/tour/TourScreen";
import { EMPTY_SHOP } from "@/lib/shop";

import { PageFrame } from "@/components/PageFrame";
import { TabBar } from "@/components/TabBar";
import { TopBar } from "@/components/TopBar";
import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";
import { LoadingState } from "@/components/states/LoadingState";
import { OfflineView } from "@/components/states/OfflineCover";
import { SettingsScreen } from "@/app/(app)/settings/SettingsScreen";
import { PrivacyScreen } from "@/app/(app)/setup/privacy/PrivacyScreen";
import { KeyScreen } from "@/app/(app)/setup/key/KeyScreen";
import { ScheduleScreen } from "@/app/(app)/setup/schedule/ScheduleScreen";
import { ExamScreen } from "@/app/(app)/setup/exam/ExamScreen";
import { DoneScreen } from "@/app/(app)/setup/done/DoneScreen";
import type { Slot } from "@/lib/schedule";
import { UploadScreen } from "@/app/(app)/materials/new/UploadScreen";
import { PackSession } from "@/app/(app)/study/[id]/PackSession";
import { StudyPath } from "@/app/(app)/study/StudyPath";
import type { Pack } from "@/lib/packs";
import demoPack from "../../../../content/packs/english/l3-1.json";
import { AdminScreen } from "@/app/(app)/settings/admin/AdminScreen";
import { ReadScreen } from "@/app/(app)/materials/[id]/ReadScreen";
import { LibraryList } from "@/app/(app)/materials/LibraryList";
import { LibraryHeader } from "@/app/(app)/materials/LibraryHeader";
import { ReadingCard } from "@/components/ReadingCard";
import { HomePath } from "@/app/(app)/HomePath";
import { PackPath } from "@/app/(app)/PackPath";
import type { PackSummary } from "@/lib/server/packs";
import { GroupScreen } from "@/app/(app)/setup/group/GroupScreen";
import { TeacherChat } from "@/app/(app)/teacher/TeacherChat";
import { WhatsNew } from "@/components/WhatsNew";
import { PlanScreen } from "@/app/(app)/plan/PlanScreen";
import { PlanSheet } from "@/app/(app)/DailyPlan";
import { queues } from "@/lib/plan";
import { studyDate } from "@/lib/setup";
import { useEffect as useSeedEffect, useState as useSeedState } from "react";
import { TimerScreen } from "@/app/(app)/timer/TimerScreen";
import { FriendsScreen } from "@/app/(app)/friends/FriendsScreen";
import { PeopleScreen } from "@/app/(app)/settings/people/PeopleScreen";
import type { Course } from "@/lib/server/course";
import type { ConceptState } from "@/lib/coursePath";
import { Mascot, MascotSays } from "@/components/Mascot";
import { BuddyScreen } from "@/app/(app)/setup/buddy/BuddyScreen";
import { LessonScreen } from "@/app/(app)/lesson/[id]/LessonScreen";
import { CardDeck } from "@/app/(app)/cards/CardDeck";
import { NotesList } from "@/app/(app)/notes/NotesList";
import type { LessonQuestion } from "@/lib/lesson";
import { RecordsView } from "@/app/(app)/records/RecordsView";
import type { Records } from "@/lib/server/records";
import { StreakCelebration } from "@/components/Streak";
import { weekOf, type WeekDay } from "@/lib/streak";

const lq = (id: string, over: Partial<LessonQuestion>): LessonQuestion => ({
  id,
  concept_id: "c1",
  type: "ox",
  prompt: "",
  choices: [],
  answer: true,
  explanation: "현재완료는 과거부터 지금까지 이어지는 일을 말할 때 써요.",
  evidence: "교과서 82쪽 3번째 문단",
  difficulty: 1,
  ...over,
});
const Q_OX = lq("q1", { type: "ox", prompt: "I have lived here since 2020. 이 문장의 현재완료는 '계속' 용법이다.", answer: true });
const Q_CHOICE = lq("q2", { type: "choice", prompt: "다음 중 관계대명사 what이 들어갈 곳은?", choices: ["This is the book ___ I bought.", "___ I want is your smile.", "The man ___ lives here is kind."], answer: 1 });
const Q_BLANK = lq("q3", { type: "blank", prompt: "She ___ already finished her homework.", choices: ["has", "have", "is"], answer: 0 });
const Q_ESSAY = lq("q4", { type: "essay", prompt: "광합성의 명반응과 암반응이 일어나는 장소와 각각 만들어지는 물질을 서술하시오.", answer: { points: [{ point: "명반응: 틸라코이드, ATP·NADPH", score: 3 }, { point: "암반응: 스트로마, 포도당", score: 3 }], model: "" }, difficulty: 3 });
import { LevelScreen } from "@/app/(app)/setup/level/LevelScreen";
import { TodayFlow } from "@/app/(app)/today/TodayFlow";
import { PrepareScreen } from "@/app/(app)/prepare/PrepareScreen";
import type { Stone } from "@/lib/planner";

const st = (id: string, subject: Stone["subject"], stage: Stone["stage"], title: string, status: Stone["status"] = "todo"): Stone => ({
  id,
  subject,
  stage,
  title,
  status,
  concept_ids: [],
  question_ids: [],
});
const SAMPLE_STONES: Stone[] = [
  st("s1", "english", "understand", "현재완료 · 관계대명사 what", "done"),
  st("s2", "english", "fill", "현재완료 · 관계대명사 what"),
  st("s3", "english", "practice", "현재완료 · 관계대명사 what"),
  st("s4", "science", "understand", "광합성 명반응 · 암반응"),
  st("s5", "science", "fill", "광합성 명반응 · 암반응"),
  st("s6", "korean_history", "understand", "흥선대원군의 개혁"),
];
const EN = ["현재완료 계속", "현재완료 경험", "관계대명사 what", "수일치", "to부정사 형용사", "가주어 it", "분사구문", "간접의문문", "so that", "too ~ to", "본문 1문단", "본문 2문단", "본문 3문단", "어휘 Lesson 3"];
const SC = ["광합성 명반응", "광합성 암반응", "세포 호흡", "효소", "삼투", "확산", "DNA 구조", "유전 법칙"];
const SAMPLE_COURSE: Course = {
  subjects: ["english", "science", "korean_history"],
  concepts: [
    ...EN.map((name, i) => ({ id: `e${i}`, name, subject: "english" as const, order: i < 10 ? i : 100_000 + i, state: (i < 4 ? "known" : i < 6 ? "learning" : "new") as ConceptState, material_id: i < 10 ? "m1" : "m2", material: i < 10 ? "영어 교과서 Lesson 3" : "영어 본문 프린트", page: i < 10 ? 40 + i * 2 : null, photo: i < 10 ? null : i - 9 })),
    ...SC.map((name, i) => ({ id: `c${i}`, name, subject: "science" as const, order: 200_000 + i, state: "new" as ConceptState, material_id: "m3", material: "통합과학 교과서", page: 12 + i * 3, photo: null })),
  ],
  pending: { korean_history: 5 },
};
const pst = (id: string, subject: Stone["subject"], stage: Stone["stage"], ids: string[], status: Stone["status"] = "todo"): Stone => ({ ...st(id, subject, stage, "", status), concept_ids: ids });
const PATH_STONES: Stone[] = [
  pst("p0", "english", "warmup", ["e0", "e2"], "done"),
  pst("p1", "english", "fill", ["e4", "e5"], "done"),
  pst("p2", "english", "practice", ["e4", "e5"]),
  pst("p3", "english", "understand", ["e6", "e7"]),
  pst("p4", "science", "understand", ["c0", "c1"]),
  pst("p5", "science", "fill", ["c0", "c1"]),
];
const SAMPLE_PLANS: Stone[][] = [3, 4, 6, 9, 12].map((n) =>
  Array.from({ length: n }, (_, i) => ({ ...SAMPLE_STONES[i % SAMPLE_STONES.length], id: `p${i}`, status: "todo" as const })),
);

const MAT = { id: "m1", owner_id: "u1", kind: "past_exam" as const, title: "영어 기출 시험지", mime: "application/pdf", file_count: 1, mine: true };
const DONE_DETAIL = {
  material: { ...MAT, status: "done", progress: 12, total: 12 },
  concepts: [
    { name: "현재완료 계속 용법", summary: "since/for와 함께 과거부터 지금까지 이어지는 일을 말해요.", evidence: "3쪽 2번 문제" },
    { name: "관계대명사 what", summary: "선행사를 포함해 '~하는 것'으로 해석해요.", evidence: "5쪽 서술형 1" },
    { name: "수일치", summary: "주어가 복수면 동사도 복수형.", evidence: "2쪽 4번 문제" },
  ],
  issues: [{ item: 7, reason: "흐려요" }],
  trend: { questions: 25, essay: 6, fromTextbook: 18, concepts: { 수일치: 4, "관계대명사 what": 3, 현재완료: 3 } },
};

const SAMPLE_SLOTS: Slot[] = [
  { day: "mon", start: "08:00", end: "16:30", kind: "school", label: "학교" },
  { day: "mon", start: "18:00", end: "22:00", kind: "academy", label: "영어학원" },
  { day: "mon", start: "22:30", end: "23:30", kind: "self", label: "자습" },
  { day: "mon", start: "00:30", end: "07:00", kind: "sleep", label: "취침" },
  { day: "tue", start: "08:00", end: "16:30", kind: "school", label: "학교" },
  { day: "tue", start: "19:00", end: "22:00", kind: "academy", label: "과학학원" },
];
const TODAY = "2026-10-18";

const noop = () => {};

/** 10-24 새 화면들은 서버에서 읽어 오니까, 갤러리에선 fetch를 견본 답으로 바꿔 끼운다 (개발용) */
const MOCKS: Record<string, unknown> = {
  "/api/shop": { ok: true, wallet: { earned: 1490, spent: 250, gems: 1240, parts: { stones: 980, days: 260, streak: 150, boost: 100 } }, shop: { ...EMPTY_SHOP, spent: 250, owned: ["f-blue", "t-hunter"], wear: { flame: "f-blue", title: "t-hunter" } }, deal: { id: "p-fireworks", price: 350 }, today: "2026-10-24", streak: 12, tickets: { free: 2, extra: 1, total: 3 }, boosted: false },
  "/api/admission": {"ok":true,"my9":2.4,"summary":"부산대 수학교육과는 최근 3년 70% 컷이 2.1~2.3 사이, 부경대 수학과는 3점대 초반이에요.","tips":["교과 전형은 남은 기말 등급이 제일 커요","안정 2 · 적정 2 · 소신 1 · 도전 1 로 나눠 써요"],"sources":[{"n":1,"title":"부산대학교 입학처 2025 수시 입시결과","url":"https://go.pusan.ac.kr"},{"n":2,"title":"부경대학교 입학처 입시결과","url":"https://ipsi.pknu.ac.kr"}],"rows":[{"univ":"부산대","dept":"수학교육과","type":"학생부교과","year":"2025","cut50":2.08,"cut70":2.28,"scale":"9","rate":"8.9:1","fill":"11","src":1},{"univ":"부산대","dept":"수학교육과","type":"학생부교과","year":"2024","cut50":2.15,"cut70":2.35,"scale":"9","rate":"7.4:1","fill":"9","src":1},{"univ":"부산대","dept":"수학교육과","type":"학생부교과","year":"2023","cut50":2.02,"cut70":2.2,"scale":"9","rate":"10.1:1","fill":"13","src":1},{"univ":"부경대","dept":"수학과","type":"학생부교과","year":"2025","cut50":2.9,"cut70":3.1,"scale":"9","rate":"6.2:1","fill":"21","src":2},{"univ":"부경대","dept":"수학과","type":"학생부교과","year":"2024","cut50":3,"cut70":3.2,"scale":"9","rate":"5.8:1","fill":"18","src":2},{"univ":"부산대","dept":"수학과","type":"학생부교과","year":"2025","cut50":2.3,"cut70":2.52,"scale":"9","rate":"7.0:1","fill":"15","src":1}]},
  "/api/rest": { ok: true, today: false, free: 2, extra: 0, total: 2, block: null, streak: 12, studied: false, dday: 51 },
  "/api/scores": { ok: true, scores: { terms: [{ id: "1-1", name: "1학년 1학기", rows: [{ subject: "공통국어1", units: 4, grade: 2 }, { subject: "공통영어1", units: 4, rank: 8, students: 120 }, { subject: "한국사1", units: 3, grade: 3 }, { subject: "통합과학1", units: 4, score: 88, mean: 64, sd: 16 }] }, { id: "t2", name: "1학년 2학기", rows: [{ subject: "공통영어2", units: 4, grade: 1 }, { subject: "통합사회2", units: 4, grade: 2 }] }], mid: [{ subject: "english", mid: 84, mean: 62, sd: 17 }, { subject: "social", mid: 72 }], target: 1, weights: { mid: 35, final: 35, perf: 30 }, likes: [{ univ: "부산대", dept: "수학교육과", type: "학생부교과", cut70: 2.28, year: "2025" }, { univ: "부경대", dept: "수학과", type: "학생부교과", cut70: 3.1, year: "2025" }] } },
};
// 생기부 리포트 견본 (입시 → 생기부 리포트)
(MOCKS["/api/scores"] as { scores: Record<string, unknown> }).scores.interview = { target: "부산대 수학교육과", qs: [{"id":"g1","src":"생기부","q":"수학 탐구반에서 피보나치 수열을 발표했는데, 이 수열이 자연 현상에서 어떻게 나타나는지 설명해 줄 수 있나요?","why":"탐구 내용을 정말 이해했는지 확인","follow":["일반항을 구할 때 어려웠던 점은?","황금비와는 어떤 관계인가요?"]},{"id":"g2","src":"생기부","q":"지역아동센터 수학 멘토링에서 가장 보람 있었던 순간은 언제였나요?","why":"교사 적성 · 공감 능력","follow":["의욕 없는 학생에게는 어떻게?","생각이 바뀐 점은?"]},{"id":"g3","src":"대학 공통","q":"우리 대학 수학교육과에 지원한 동기와 꿈꾸는 교사의 모습을 말해 주세요.","why":"지원 동기 · 진로 일관성","follow":["우리 학과 커리큘럼 중 기대되는 것은?","어떤 영향을 주는 교사가 되고 싶나요?"]},{"id":"g4","src":"전공","q":"수학을 어려워하는 학생에게 함수 개념을 처음 가르친다면 어떻게 시작하겠어요?","why":"교수 설계 기초","follow":["실생활 예시를 하나 들어 보세요","오개념이 생기면?"]}], log: [{ id: "g3", total: 72, at: "2026-10-24T12:00:00Z" }] };
(MOCKS["/api/scores"] as { scores: Record<string, unknown> }).scores.profile = { dream: "수학 선생님", acts: "", report: {"at":"2026-10-25","from":"file","dream":"수학 선생님","type":{"title":"솔선수범하는 탐구열정","word":"다재다능형"},"tags":["성적우수","성실생활","리더형","탐구왕성"],"radar":[{"name":"성적","score":88},{"name":"전공","score":72},{"name":"출결","score":95},{"name":"리더십","score":64},{"name":"창체","score":70},{"name":"세특","score":81}],"top":[{"name":"수학적 역량","desc":"수학을 도구로 문제를 나누고 끝까지 풀어내는 힘이 세특 곳곳에 드러나요. 피보나치 수열 탐구가 대표 근거예요."},{"name":"과학적 역량","desc":"산화·환원 실험 보고서에서 변인을 스스로 정하고 결과를 해석한 기록이 있어요."},{"name":"협업 · 소통","desc":"모둠 탐구에서 역할을 나누고 발표를 이끈 기록이 여러 번 나와요."}],"quotes":[{"tag":"성실성과 규칙준수","text":"급식 도우미를 하며 책임감을 느끼고, 친구들이 고맙다고 할 때 보람을 느껴 더 열심히 함."},{"tag":"협업소통과 나눔배려","text":"팀 과제에서 역할을 나누고 실패해도 포기하지 않고 다시 도전하는 모습을 꾸준히 보여 줌."},{"tag":"탐구력","text":"수열의 규칙을 스스로 찾아 일반항을 세우고 친구들에게 설명하는 활동을 주도함."}],"crit":[{"name":"기록 충실성","score":78,"note":"과목마다 활동이 구체적으로 남았어요"},{"name":"학업역량","score":86,"note":"교과 성취와 탐구가 같이 보여요"},{"name":"진로역량","score":71,"note":"교육 관련 활동이 조금 더 있으면 좋아요"},{"name":"공동체역량","score":80,"note":"모둠·봉사 기록이 고르게 있어요"}],"ai":812.5,"feedback":"학업역량이 특히 좋아서 학생부교과와 학생부종합 둘 다 노릴 만해요. 진로(수학교육) 활동을 2학년에 한두 개 더 쌓으면 종합 전형에서 훨씬 단단해져요.","fields":[{"name":"수학교육","fit":88,"why":"수학 탐구 + 설명하기를 좋아하는 기록"},{"name":"수학 · 통계","fit":76,"why":"수열·규칙 탐구가 꾸준해요"},{"name":"초등교육","fit":64,"why":"멘토링 봉사 기록"}],"strengths":["수학 세특이 깊고 구체적이에요","출결이 성실해요"],"gaps":["진로(교육) 관련 활동이 아직 적어요","독서 기록이 짧아요"],"next":["수학 시간에 배운 개념을 친구에게 가르치는 멘토링 기록 남기기","'수학교육의 역사' 같은 주제로 탐구 보고서 쓰기","진로 관련 책 1권 읽고 독서 기록 남기기","모둠 발표에서 정리 역할 맡기"],"books":["이상한 수학책 - 벤 올린","수학이 필요한 순간 - 김민형"],"plans":[{"type":"학생부종합","level":"추천","why":"탐구 기록이 깊어서 종합 평가에서 유리해요"},{"type":"학생부교과","level":"가능","why":"내신 유지가 되면 안정 지원으로 좋아요"}],"summary":"친구들이 믿고 따르는 성실함에 수학 탐구 열정까지 갖췄어요. 교과 성취와 세특이 탄탄해서, 희망 전공 쪽 활동만 조금 더 채우면 크게 클 수 있어요."} };
(MOCKS["/api/scores"] as { scores: Record<string, unknown> }).scores.likes = [{"univ":"부산대","dept":"수학교육과","type":"학생부교과","cut70":2.28,"year":"2025"},{"univ":"부경대","dept":"수학과","type":"학생부교과","cut70":3.1,"year":"2025"},{"univ":"부산대","dept":"수학과","type":"학생부교과","cut70":2.6,"year":"2025"},{"univ":"부산교대","dept":"초등교육과","type":"학생부교과","cut70":2.45,"year":"2025"},{"univ":"경북대","dept":"수학교육과","type":"학생부교과","cut70":2.75,"year":"2025"},{"univ":"동아대","dept":"수학과","type":"학생부교과","cut70":3.6,"year":"2025"},{"univ":"부산대","dept":"통계학과","type":"학생부교과","cut70":2.9,"year":"2025"}];
const JEONGSI = {"ok":true,"avg":84.3,"summary":"고1 모의고사는 실제 수능과 달라 참고용이에요. 대학마다 반영 비율과 영어 점수가 달라요.","tips":["수학 백분위를 5만 올려도 가군 선택지가 크게 늘어요"],"sources":[{"n":1,"title":"2025 정시 배치 참고표","url":"https://example.com"}],"rows":[{"univ":"부산대","dept":"수학교육과","gun":"가","cut":88,"fit":"도전","chance":6,"kan":1,"src":1},{"univ":"부경대","dept":"수학과","gun":"나","cut":80,"fit":"안정","chance":97,"kan":9,"src":1},{"univ":"동아대","dept":"수학과","gun":"다","cut":75,"fit":"안정","chance":97,"kan":9,"src":1},{"univ":"부산대","dept":"통계학과","gun":"가","cut":85,"fit":"소신","chance":46,"kan":5,"src":1},{"univ":"경북대","dept":"수학과","gun":"나","cut":84,"fit":"적정","chance":65,"kan":6,"src":null}]};
// 갤러리를 불러올 때 한 번만 (화면 그리는 중에 바꾸지 않게)
if (typeof window !== "undefined") {
  const real = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const hit = Object.keys(MOCKS).find((k) => url.startsWith(k));
    if (hit === "/api/admission" && typeof init?.body === "string" && init.body.includes('"inseoul"')) return new Response(JSON.stringify({ ok: true, source: "대학어디가 2026 · 유니브클래스 5등급 환산", rows: [{"u":"건국대학교","d":"수학교육과","t":"KU지역균형","k":"교과","g9":1.62,"o":1.25,"s":1.04},{"u":"건국대학교","d":"컴퓨터공학부","t":"KU지역균형","k":"교과","g9":1.68,"o":1.27,"s":1.07},{"u":"건국대학교","d":"경영학과","t":"KU지역균형","k":"교과","g9":1.85,"o":1.34,"s":1.17},{"u":"건국대학교","d":"수학교육과","t":"KU자기추천","k":"종합","g9":2.15,"o":1.5,"s":1.34},{"u":"건국대학교","d":"컴퓨터공학부","t":"KU자기추천","k":"종합","g9":2.28,"o":1.6,"s":1.42},{"u":"건국대학교","d":"경영학과","t":"KU자기추천","k":"종합","g9":2.33,"o":1.63,"s":1.45},{"u":"건국대학교","d":"기술경영학과","t":"KU자기추천","k":"종합","g9":3.95,"o":2.52,"s":2.46}] }), { headers: { "content-type": "application/json" } });
    if (hit === "/api/admission" && typeof init?.body === "string" && init.body.includes('"interview_grade"')) return new Response(JSON.stringify({ ok: true, grade: { content: 7, logic: 6, major: 8, delivery: 5, total: 65, good: "멘토링 20시간이라는 실제 경험으로 시작해서 진정성이 느껴져요.", fix: "결론(왜 교사인지)을 맨 앞에 두고, 보람을 느낀 순간을 숫자나 장면으로 말해 봐요.", better: "저는 학생이 스스로 원리를 발견하게 돕는 수학 교사가 되고 싶습니다. 지역아동센터에서 20시간 멘토링을 하며 분수를 어려워하던 4학년 학생이 피자 그림으로 원리를 이해하고 문제를 혼자 풀었을 때 가장 큰 보람을 느꼈습니다.", follow: "그 학생이 다시 막혔을 때는 어떻게 했나요?" } }), { headers: { "content-type": "application/json" } });
    if (hit === "/api/admission" && typeof init?.body === "string" && init.body.includes('"explore"')) return new Response(JSON.stringify({ ok: true, topics: [{"id":"x1","field":"자연 · 수학 × 생명과학","title":"개체군 증식 모델에서 점화식과 수열의 극한을 통한 생태계 변화 예측","methods":["문헌조사","통계분석"],"fusion":true,"common":"보통","commonWhy":"피보나치 토끼 문제는 흔하지만, 로지스틱 점화식과 실제 데이터를 결합하면 참신해요.","toc":["1. 동기: 개체 수 증가 규칙을 수열로 정량화","2. 이론: 피보나치 모델·로지스틱 점화식","3. 방법: 국가생물다양성정보포털 데이터로 점화식 세우기","4. 결과: 수렴값으로 환경수용능력 추정","5. 결론·한계: 환경 변수 미반영"],"next":["수학Ⅱ 수열의 극한과 연계 심화","생명과학 개체군 단원 발표"],"books":["이상한 수학책 - 벤 올린"],"why":"수학 교사로서 실생활 융합 수업을 설계하는 역량을 보여 줘요."},{"id":"x2","field":"사회 · 수학 × 경제","title":"등비수열 원리합계로 분석한 연금 수령 방식의 금융 수학","methods":["통계분석"],"fusion":true,"common":"높음","commonWhy":"원리합계는 단골 주제라 국민연금 실제 데이터로 비틀어야 해요.","toc":["1. 동기","2. 이론","3. 방법","4. 결과","5. 결론"],"next":["경제 교과 연계 발표"],"books":[],"why":"실생활 수학 교육의 필요성을 보여 줘요."}] }), { headers: { "content-type": "application/json" } });
    if (url.startsWith("/api/scores/import")) return new Response(JSON.stringify({"ok":true,"kind":"term","year":1,"semester":2,"note":"1학년 2학기 학기말 성적 3과목을 읽었어요.","rows":[{"subject":"공통국어2","subjectId":null,"units":4,"score":88,"mean":71.2,"sd":14.3,"grade":2,"rank":null,"students":212,"ach":"A"},{"subject":"공통영어2","subjectId":"english","units":4,"score":94,"mean":68,"sd":16,"grade":1,"rank":null,"students":212,"ach":"A"},{"subject":"통합과학2","subjectId":"science","units":4,"score":79,"mean":63.8,"sd":17.4,"grade":3,"rank":null,"students":212,"ach":"C"}]}), { headers: { "content-type": "application/json" } });
    if (hit === "/api/admission" && typeof init?.body === "string" && init.body.includes('"jeongsi"')) return new Response(JSON.stringify(JEONGSI), { headers: { "content-type": "application/json" } });
    return hit && (!init?.method || init.method === "GET" || hit === "/api/admission") ? new Response(JSON.stringify(MOCKS[hit]), { headers: { "content-type": "application/json" } }) : real(input, init);
  };
}
function Mocked({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

export function Gallery({ name, packs = [] }: { name: string; packs?: PackSummary[] }) {
  switch (name) {
    case "shop":
      return <Mocked><PageFrame kind="pushed"><ShopScreen /></PageFrame></Mocked>;
    case "admission":
      return <Mocked><PageFrame kind="tab" wide><AdmissionScreen /></PageFrame><TabBar current="/admission" /></Mocked>;
    case "rest":
      return <Mocked><PageFrame kind="pushed"><RestScreen /></PageFrame></Mocked>;
    case "tour":
      return <PageFrame kind="pushed"><TourScreen /></PageFrame>;
    case "setup-privacy":
      return <PageFrame kind="pushed"><PrivacyScreen /></PageFrame>;
    case "setup-key":
      return <PageFrame kind="pushed"><KeyScreen /></PageFrame>;
    case "setup-schedule":
      return <PageFrame kind="pushed"><ScheduleScreen /></PageFrame>;
    case "setup-schedule-result":
      return <PageFrame kind="pushed"><ScheduleScreen initialText="학교 8시~4시 반" initialSlots={SAMPLE_SLOTS} /></PageFrame>;
    case "setup-exam":
      return <PageFrame kind="pushed"><ExamScreen today={TODAY} /></PageFrame>;
    case "setup-subjects":
      return <PageFrame kind="pushed"><ExamScreen today={TODAY} initialPage={2} /></PageFrame>;
    case "setup-done":
      return <PageFrame kind="pushed"><DoneScreen /></PageFrame>;
    case "materials-new":
      return <PageFrame kind="pushed"><UploadScreen ranges={{ english: "교과서 80~132쪽" }} /></PageFrame>;
    case "material-reading":
      return <PageFrame kind="pushed"><ReadScreen id="m1" preview={{ ...DONE_DETAIL, material: { ...DONE_DETAIL.material, status: "reading", progress: 4 } }} /></PageFrame>;
    case "material-done":
      return <PageFrame kind="pushed"><ReadScreen id="m1" preview={DONE_DETAIL} /></PageFrame>;
    case "library":
      return (
        <PageFrame kind="pushed">
          <LibraryHeader />
          <LibraryList
            rows={[
              { id: "a", kind: "notes", title: "과학 10/18 필기", status: "reading", progress: 2, total: 4, created_at: "", mine: true },
              { id: "b", kind: "past_exam", title: "영어 기출 시험지", status: "done", progress: 12, total: 12, created_at: "", mine: true },
              { id: "c", kind: "textbook", title: "한국사 교과서", status: "done", progress: 40, total: 40, created_at: "", mine: false },
            ]}
          />
        </PageFrame>
      );
    case "home-reading":
      return (
        <Tab current="/">
          <TopBar school="경성고" grade={2} exam={{ name: "2학기 기말고사", dday: 18 }} />
          <ReadingCard id="m1" title="과학 10/18 필기" progress={2} total={4} />
        </Tab>
      );
    case "home-exam":
      return (
        <Tab current="/">
          <TopBar school="경성고" grade={2} exam={{ name: "2학기 기말고사", dday: 18 }} />
          <EmptyState art="plan" title="오늘 계획을 짜요" body="컨디션만 고르면 오늘 할 돌다리가 생겨요." action={{ label: "오늘 계획 짜기", href: "/today" }} />
        </Tab>
      );
    case "plan-sheet":
    case "plan-sheet-late":
      return <PlanSheet plan={{ per: { english: 3, korean_history: name === "plan-sheet" ? 4 : 2, science: 2 } }} packs={packs} q={queues(packs, () => false)} total={packs.reduce((n, p) => n + p.stages.length, 0)} examDate="2026-12-14" today="2026-10-21" onClose={() => {}} onSaved={() => {}} />;
    case "plan-screen-done":
      return (
        <SeedDone packs={packs}>
          <PlanScreen packs={packs} plan={{ per: { english: 2, korean_history: 2, science: 2 } }} examDate="2026-12-14" examDays={55} projects={[]} />
        </SeedDone>
      );
    case "plan-screen":
      return (<PageFrame kind="pushed" wide><PlanScreen packs={packs} plan={{ per: { english: 2, korean_history: 2, science: 2 } }} examDate="2026-12-14" examDays={55} projects={[{ id: "p-1", title: "국어 수행평가 시 암송", kind: "cram", deadline: "2026-10-21", goal: "토씨 하나 안 틀리고", steps: 20, questions: 12 }]} /></PageFrame>);
    case "home-plan-new":
      return (
        <Tab current="/">
          <PackPath packs={packs} notes={{}} examDate="2026-12-14" />
        </Tab>
      );
    case "home-packs":
      return (
        <Tab current="/">
          <TopBar school="경성고" grade={1} exam={{ name: "2학기 기말고사", dday: 56 }} streak={{ count: 3, today: false }} />
          <PackPath packs={packs} notes={{ "korean_history-2-2": 2 }} plan={{ per: { english: 2, korean_history: 2, science: 2 } }} examDate="2026-12-14" />
        </Tab>
      );
    case "home-path":
      return (
        <Tab current="/">
          <TopBar school="경성고" grade={2} exam={{ name: "2학기 기말고사", dday: 18 }} streak={{ count: 3, today: false }} />
          <HomePath stones={PATH_STONES} course={SAMPLE_COURSE} />
        </Tab>
      );
    case "home-course":
      return (
        <Tab current="/">
          <TopBar school="경성고" grade={2} exam={{ name: "2학기 기말고사", dday: 18 }} streak={{ count: 0, today: false }} />
          <HomePath stones={[]} course={SAMPLE_COURSE} />
        </Tab>
      );
    case "setup-exam-shared":
      return (
        <PageFrame kind="pushed">
          <ExamScreen today="2026-10-18" shared={{ name: "2학기 기말고사", exam_date: "2026-12-04", friends: 3, subjects: [{ subject: "english", range: "Lesson 3~4, 모의고사 9월" }, { subject: "science", range: "1~3단원" }] }} />
        </PageFrame>
      );
    case "setup-group":
      return <PageFrame kind="pushed"><GroupScreen school="경성고등학교" grade={2} prefs={{}} members={["김민준", "이서연", "박지호", "최유나"]} shared={3} /></PageFrame>;
    case "setup-group-first":
      return <PageFrame kind="pushed"><GroupScreen school="경성고등학교" grade={2} prefs={{}} members={[]} shared={0} /></PageFrame>;
    case "teacher":
      return (
        <Tab current="/teacher">
          <TeacherChat
            hasKey
            subjects={["english", "science"]}
            todayChanges={[
              { id: 4, kind: "hide", label: "범위에서 뺌: Ⅱ-3 6·25 전쟁과 이승만 정부", href: "/", undoable: true, undone: false },
              { id: 3, kind: "plan", label: "분량: 한국사 4 → 5돌", href: "/plan", undoable: true, undone: false },
              { id: 2, kind: "redo", label: "다시 하기 · Ⅱ-4 4·19 혁명과 5·16 · 개념 1", href: "/", undoable: true, undone: false },
              { id: 1, kind: "add", label: "오늘 할 일 보너스 · 한국사 어려운 문제 25", href: "/", undoable: true, undone: false },
            ]}
            packs={[{ id: "korean_history-2-4", title: "Ⅱ-4 4·19 혁명과 5·16 군사 정변", subject: "korean_history" }, { id: "english-l3-1", title: "3과 ① 모뉴먼츠 맨의 탄생과 임무", subject: "english" }]}
            history={[
              { id: 1, role: "me", body: "오늘은 한국사 어려운 문제 많이 풀고 싶어. 그리고 2-4 개념 1은 다시 할래", material_id: null, created_at: "" },
              { id: 2, role: "buddy", body: "좋아, 두 개 바꿨어! 어려운 문제는 오늘 할 일 맨 아래 보너스로 넣었어.", material_id: null, created_at: "", links: [{ label: "오늘 할 일 보너스 · 한국사 어려운 문제 25", href: "/", kind: "add", id: 1 }, { label: "다시 하기 · Ⅱ-4 4·19 혁명과 5·16 · 개념 1", href: "/study/x", kind: "redo", id: 2 }] },
              { id: 3, role: "me", body: "한국사 위주로 하루 분량 바꿔 주고, 2-3은 범위에서 빼 줘", material_id: null, created_at: "" },
              { id: 4, role: "buddy", body: "바꿨어! 한국사를 하루 5돌로 올려서 1회독이 11/14에 끝나.", material_id: null, created_at: "", links: [{ label: "분량: 한국사 4 → 5돌", href: "/plan", kind: "plan", id: 3 }, { label: "범위에서 뺌: Ⅱ-3 6·25 전쟁과 이승만 정부", href: "/", kind: "hide", id: 4 }] },
            ]}
          />
        </Tab>
      );
    case "teacher-empty":
      return (
        <Tab current="/teacher">
          <TeacherChat hasKey={false} subjects={["english", "science"]} history={[]} />
        </Tab>
      );
    case "pack":
      return <PageFrame kind="pushed"><PackSession pack={demoPack as unknown as Pack} prev={null} /></PageFrame>;
    case "packs":
      return (
        <PageFrame kind="pushed">
          <StudyPath packs={[{ id: "english-l3-1", subject: "english", book: "공통영어2", title: "3과 ① 모뉴먼츠 맨의 탄생과 임무", order: 31, pages: "본문 1쪽", lines: 16, questions: 64, stages: [] }, { id: "english-l3-2", subject: "english", book: "공통영어2", title: "3과 ② 알타우제 소금 광산", order: 32, pages: "본문 2쪽", lines: 19, questions: 63, stages: [] }]} />
        </PageFrame>
      );
    case "admin":
      return (
        <PageFrame kind="pushed">
          <AdminScreen
            reports={[{"key":"p1","table":"pack_reports","id":1,"kind":"범위 아님","where":"Ⅱ-06 불평등 해결과 정의의 실현","href":"/study/social-06","note":"우리 학교는 적극적 평등 실현 조치 부분 안 배웠어요","who":"김민준","at":"2026-10-25T11:07:27.808Z"},{"key":"p2","table":"pack_reports","id":2,"kind":"내용 틀림","where":"Ⅰ-2 04 산화와 환원","href":"/study/science-04","note":"실전 2단계 7번 정답이 ③ 같아요","who":"이서연","at":"2026-10-24T12:07:27.808Z"},{"key":"q3","table":"question_reports","id":3,"kind":"애매함","where":"다음 중 연대권에 해당하는 것은?","href":null,"note":null,"who":"박지호","at":"2026-10-21T14:07:27.808Z"}]}
            waiting={1}
            activity={[
              { id: "a1", name: "김민준", status: "approved", joined_at: "2026-10-10T00:00:00Z", has_key: true, key_shared: true, materials: 3, answers_7d: 84, minutes_7d: 126, correct_7d: 66, last_study: "2026-10-18" },
              { id: "a2", name: "이서연", status: "approved", joined_at: "2026-10-12T00:00:00Z", has_key: false, key_shared: false, materials: 0, answers_7d: 0, minutes_7d: 0, correct_7d: 0, last_study: null },
              { id: "a3", name: "박지호", status: "pending", joined_at: "2026-10-18T00:00:00Z", has_key: false, key_shared: false, materials: 0, answers_7d: 0, minutes_7d: 0, correct_7d: 0, last_study: null },
            ]}
            materials={[
              { id: "m1", title: "통합과학 교과서 2단원", owner_name: "김민준", kind: "textbook", subject: "science", status: "done", progress: 30, total: 30, concepts: 41, questions: 287, created_at: "2026-10-17T00:00:00Z" },
              { id: "m2", title: "영어 기출 시험지", owner_name: "김민준", kind: "past_exam", subject: "english", status: "reading", progress: 4, total: 12, concepts: 6, questions: 0, created_at: "2026-10-18T00:00:00Z" },
              { id: "m3", title: "한국사 필기", owner_name: "이서연", kind: "notes", subject: "korean_history", status: "uploading", progress: 0, total: 0, concepts: 0, questions: 0, created_at: "2026-10-18T00:00:00Z" },
            ]}
          />
        </PageFrame>
      );
    case "people":
      return (
        <PageFrame kind="pushed">
          <PeopleScreen
            people={[
              { id: "1", name: "김민준", email: "minjun@example.com", school: "경성고등학교", grade: 2, status: "pending", created_at: "2026-10-18T10:00:00Z" },
              { id: "2", name: "이서연", email: "seoyeon@example.com", school: null, grade: null, status: "pending", created_at: "2026-10-18T11:00:00Z" },
              { id: "3", name: "박지호", email: "jiho@example.com", school: "경성고등학교", grade: 2, status: "approved", created_at: "2026-10-17T09:00:00Z" },
            ]}
          />
        </PageFrame>
      );
    case "setup-buddy":
      return <PageFrame kind="pushed"><BuddyScreen /></PageFrame>;
    case "setup-buddy-picked":
      return <PageFrame kind="pushed"><BuddyScreen initial="usagi" /></PageFrame>;
    case "setup-level":
      return <PageFrame kind="pushed"><LevelScreen subjects={["english", "science"]} scale={5} /></PageFrame>;
    case "lesson-ox":
      return <PageFrame kind="pushed"><LessonScreen stone={SAMPLE_STONES[1]} questions={[Q_OX, Q_CHOICE, Q_BLANK]} preview={{}} /></PageFrame>;
    case "lesson-choice":
      return <PageFrame kind="pushed"><LessonScreen stone={SAMPLE_STONES[1]} questions={[Q_CHOICE, Q_OX]} preview={{}} /></PageFrame>;
    case "lesson-blank":
      return <PageFrame kind="pushed"><LessonScreen stone={SAMPLE_STONES[1]} questions={[Q_BLANK, Q_OX]} preview={{}} /></PageFrame>;
    case "lesson-essay":
      return <PageFrame kind="pushed"><LessonScreen stone={SAMPLE_STONES[2]} questions={[Q_ESSAY, Q_OX]} preview={{}} /></PageFrame>;
    case "lesson-right":
      return <PageFrame kind="pushed"><LessonScreen stone={SAMPLE_STONES[1]} questions={[Q_CHOICE, Q_OX]} preview={{ phase: "checked", correct: true }} /></PageFrame>;
    case "lesson-wrong":
      return <PageFrame kind="pushed"><LessonScreen stone={SAMPLE_STONES[1]} questions={[Q_OX, Q_CHOICE]} preview={{ phase: "checked", correct: false }} /></PageFrame>;
    case "mascot":
      return (
        <PageFrame kind="pushed">
          <div style={{ display: "flex", flexWrap: "wrap", gap: 16, padding: 24 }}>
            <h1 style={{ width: "100%" }}>캐릭터</h1>
            <Mascot mood="happy" size={150} />
            <Mascot mood="cheer" size={150} />
            <Mascot mood="think" size={150} />
            <Mascot mood="wow" size={150} />
            <MascotSays mood="happy">이제 가장 알맞은 시작점을 찾아봐요!</MascotSays>
          </div>
        </PageFrame>
      );
    case "today-intro":
      return <PageFrame kind="pushed"><TodayFlow plans={SAMPLE_PLANS} notes={[{ subject: "english", adjust: "harder", accuracy: 94 }, { subject: "science", adjust: "easier", accuracy: 52 }]} preview /></PageFrame>;
    case "today-lever":
      return <PageFrame kind="pushed"><TodayFlow plans={SAMPLE_PLANS} initialStep="lever" preview /></PageFrame>;
    case "prepare":
      return <PageFrame kind="pushed"><PrepareScreen total={30} preview={{ left: 12, made: 104 }} /></PageFrame>;
    case "prepare-done":
      return <PageFrame kind="pushed"><PrepareScreen total={30} preview={{ left: 0, made: 192 }} /></PageFrame>;
    case "home-empty":
      return (
        <Tab current="/">
          <TopBar school="경성고" grade={2} />
          <EmptyState
            art="calendar"
            title="시험부터 등록해요"
            body="시험 날짜와 범위를 알려주면 AI가 오늘 할 공부를 정해줘요."
            action={{ label: "시험 등록하기", href: "/setup" }}
          />
        </Tab>
      );
    case "cards":
      return (<Tab current="/cards"><CardDeck preview total={12} cards={[{ concept_id: "c1", name: "현재완료 계속 용법", summary: "since/for와 함께 과거부터 지금까지 이어지는 일을 말해요. I have lived here since 2020.", evidence: "교과서 82쪽", subject: "english", stuck: false, reps: 1 }, { concept_id: "c2", name: "광합성 명반응", summary: "틸라코이드에서 빛에너지로 ATP와 NADPH를 만들어요.", evidence: "필기 사진 2", subject: "science", stuck: true, reps: 0 }]} /></Tab>);
    case "notes":
      return (<Tab current="/notes"><NotesList notes={[{ concept_id: "c1", name: "현재완료 계속 용법", subject: "english", wrong: 3, question_ids: ["a", "b", "c"], last: "" }, { concept_id: "c2", name: "광합성 명반응과 암반응", subject: "science", wrong: 1, question_ids: ["d"], last: "" }, { concept_id: "c3", name: "흥선대원군의 개혁", subject: "korean_history", wrong: 2, question_ids: ["e", "f"], last: "" }]} packs={[{ pack_id: "2-4", title: "4·19 혁명과 5·16 군사 정변", subject: "korean_history", count: 7 }]} /></Tab>);
    case "cards-empty":
      return (
        <Tab current="/cards">
          <CardDeck cards={[]} total={0} preview />
        </Tab>
      );
    case "timer":
      return <TimerScreen />;
    case "friends-duel":
      return (
        <FriendsScreen
          monday="2026-10-19"
          board={[
            { id: "a", name: "나", is_me: true, streak: 4, today_minutes: 40, finished: false, week_answers: 80, week_minutes: 160, week_correct: 66, poked_today: false },
            { id: "b", name: "민준", is_me: false, streak: 2, today_minutes: 0, finished: false, week_answers: 50, week_minutes: 120, week_correct: 40, poked_today: false },
            { id: "c", name: "서연", is_me: false, streak: 7, today_minutes: 55, finished: true, week_answers: 120, week_minutes: 210, week_correct: 101, poked_today: false },
          ]}
          live={[{ id: "c", name: "서연", subject: "korean_history", started_at: "2026-10-21T11:37:00.000Z", is_me: false }]}
          duels={[
            { id: 1, week: "2026-10-19", other: "c", other_name: "서연", i_sent: true, status: "accepted", my_score: 292, their_score: 412 },
            { id: 2, week: "2026-10-19", other: "b", other_name: "민준", i_sent: false, status: "pending", my_score: 292, their_score: 200 },
            { id: 3, week: "2026-10-12", other: "b", other_name: "민준", i_sent: true, status: "accepted", my_score: 380, their_score: 210 },
          ]}
          league={[
            { id: "c", name: "서연", is_me: false, tier: 3, score: 412 },
            { id: "d", name: "지호", is_me: false, tier: 2, score: 304 },
            { id: "a", name: "나", is_me: true, tier: 2, score: 292 },
            { id: "b", name: "민준", is_me: false, tier: 2, score: 200 },
          ]}
        />
      );
    case "whats-new":
      return (
        <Tab current="/">
          <WhatsNew />
        </Tab>
      );
    case "notes-empty":
      return (
        <Tab current="/notes">
          <NotesList notes={[]} packs={[]} />
        </Tab>
      );
    case "records-empty":
      return (
        <Tab current="/records">
          <EmptyState art="calendar" title="시험을 등록하면 기록이 쌓여요" action={{ label: "시험 등록하기", href: "/setup" }} />
        </Tab>
      );
    case "records":
      return (
        <Tab current="/records">
          <RecordsView records={SAMPLE_RECORDS} />
        </Tab>
      );
    case "records-fresh":
      return (
        <Tab current="/records">
          <RecordsView records={{ ...SAMPLE_RECORDS, streak: { count: 0, today: false }, best: 0, week: SAMPLE_WEEK.map((d) => ({ ...d, mark: "none" })), today: { date: "2026-10-14", minutes: 0, done: 0, total: 0 }, totals: { minutes: 0, answers: 0, days: 0 } }} />
        </Tab>
      );
    case "streak-kept":
      return <PageFrame kind="pushed"><StreakCelebration news={{ count: 3, week: SAMPLE_WEEK, justKept: true, justCompleted: false }} onDone={() => {}} /></PageFrame>;
    case "streak-complete":
      return <PageFrame kind="pushed"><StreakCelebration news={{ count: 3, week: SAMPLE_WEEK.map((d) => (d.today ? { ...d, mark: "complete" } : d)), justKept: false, justCompleted: true }} onDone={() => {}} /></PageFrame>;
    case "settings":
      return (
        <PageFrame kind="pushed">
          <SettingsScreen me={{ name: "김경성", school: "경성고", grade: 2 }} prefs={{ sound: true, buddy: "hachiware", start: null, placed: false, group: null }} version="0.1.0" />
        </PageFrame>
      );
    case "settings-notify":
      return (
        <PageFrame kind="pushed">
          <SettingsScreen me={{ name: "김경성", school: "경성고", grade: 2 }} prefs={{ sound: true, buddy: "hachiware", start: null, placed: false, group: null, notify: { on: true, level: "spicy", classFrom: "08:00", classTo: "16:30" } }} version="0.1.0" />
        </PageFrame>
      );
    case "error":
      return (
        <PageFrame kind="pushed">
          <ErrorState onRetry={noop} />
        </PageFrame>
      );
    case "error-tab":
      return (
        <Tab current="/cards">
          <ErrorState onRetry={noop} />
        </Tab>
      );
    case "loading":
      return (
        <PageFrame kind="pushed">
          <LoadingState />
        </PageFrame>
      );
    case "offline":
      return <OfflineView onRetry={noop} />;
    case "not-found":
      return (
        <PageFrame kind="pushed">
          <EmptyState title="없는 화면이에요" body="주소가 바뀌었거나 지워진 화면이에요." action={{ label: "홈으로", href: "/", back: true }} />
        </PageFrame>
      );
    case "setup":
      return (
        <PageFrame kind="pushed">
          <EmptyState
            title="처음 설정은 다음 업데이트에서 열려요"
            body="시험 날짜·과목·범위를 넣는 화면을 만들고 있어요."
            action={{ label: "홈으로", onClick: noop }}
          />
        </PageFrame>
      );
    default:
      return <p>unknown screen: {name}</p>;
  }
}

const SAMPLE_WEEK: WeekDay[] = weekOf(
  new Map([
    ["2026-10-12", { date: "2026-10-12", minutes: 22, done: 3, total: 3 }],
    ["2026-10-13", { date: "2026-10-13", minutes: 18, done: 2, total: 4 }],
    ["2026-10-14", { date: "2026-10-14", minutes: 16, done: 2, total: 4 }],
  ]),
  "2026-10-14",
);

const SAMPLE_RECORDS: Records = {
  streak: { count: 3, today: true },
  range: { pct: 38, done: 57, total: 150, bySubject: [{ subject: "english", done: 20, total: 36 }, { subject: "science", done: 12, total: 40 }], pace: 6, endAt: "2026-11-18", examDate: "2026-12-14", week: 78, lastWeek: 72, weakest: { packId: "soc-05", title: "사회 Ⅱ-05 정의관", subject: "social", accuracy: 52, wrongs: 9 } },
  rest: { left: 2, free: 2, extra: 0, today: false, block: null },
  plan: null,
  best: 5,
  week: SAMPLE_WEEK,
  today: { date: "2026-10-14", minutes: 16, done: 2, total: 4 },
  totals: { minutes: 412, answers: 286, days: 9 },
  subjects: [
    { subject: "english", total: 24, known: 9, learning: 6, answered: 120, accuracy: 82 },
    { subject: "science", total: 18, known: 3, learning: 5, answered: 64, accuracy: 67 },
    { subject: "korean_history", total: 0, known: 0, learning: 0, answered: 0, accuracy: null },
  ],
};

function Tab({ current, children }: { current: string; children: React.ReactNode }) {
  return (
    <>
      <PageFrame kind="tab">{children}</PageFrame>
      <TabBar current={current} />
    </>
  );
}

/** 갤러리: "다 끝냈을 때" 화면을 보려고 오늘 목록을 첫 팩 돌들로, 그 팩을 끝낸 걸로 기기에 적어 둔다 (개발용). */
function SeedDone({ packs, children }: { packs: PackSummary[]; children: React.ReactNode }) {
  const [ok, setOk] = useSeedState(false);
  useSeedEffect(() => {
    if (!packs[0]) return;
    const p = packs[0];
    const keys = Array.from({ length: Math.min(6, p.stages.length) }, (_, k) => `${p.id}#${k}`);
    localStorage.setItem(`pack-done:${p.id}`, "1");
    localStorage.setItem("plan-day", JSON.stringify({ date: studyDate(new Date()), sig: JSON.stringify({ english: 2, korean_history: 2, science: 2 }), keys, extra: [] }));
    const t = setTimeout(() => setOk(true), 0);
    return () => clearTimeout(t);
  }, [packs]);
  return ok ? <>{children}</> : null;
}
