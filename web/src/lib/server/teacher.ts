import type { SupabaseClient } from "@supabase/supabase-js";
import { getBuddy, isBuddyId, type BuddyId } from "@/lib/buddies";
import type { NoteStage } from "@/lib/packs";
import { openWrongs, packStages, packSteps, STAGE_NAMES } from "@/lib/packSteps";
import { parsePrefs, savePrefs } from "@/lib/prefs";
import { DEFAULT_PLAN, forecast, parsePlan, perDayOf, type PlanDefer, type PlanPrefs } from "@/lib/plan";
import { EXAM_NAMES, SUBJECTS, studyDate } from "@/lib/setup";
import { DEFAULT_NOTIFY, parseNotify } from "@/lib/notify";
import { loadGroupKeys, loadMyKey } from "./aiKey";
import { recordChange, type ChangeKind, type Undo } from "./changes";
import { fieldStream } from "@/lib/partialJson";
import { averageGrade, rankFor, type GradeEntry } from "@/lib/grade";
import { scoreReport, to9 } from "@/lib/admission";
import { EMPTY_REST, REST_BLOCK_TEXT, restBlock, spendRest, ticketsLeft } from "@/lib/rest";
import { CHAT_LADDER, generateJson, MODEL_MAIN, type AiFailure, type MediaPart } from "./gemini";
import { poolJson } from "./pool";
import { listProgress, saveProgress } from "./packProgress";
import { getPack, listPacks } from "./packs";
import { composeMix, deleteProject, listProjects, materialSource, PROJECT_ID, type MixPick } from "./projects";

type Me = { supabase: SupabaseClient; userId: string };

export type ChatMessage = { id: number; role: "me" | "buddy"; body: string; material_id: string | null; created_at: string };
/** What the assistant did (a button to go there) or still has to do from the device (a long AI job). */
export type Done = { label: string; href?: string; kind?: ChangeKind; id?: number };
export type Job =
  | { kind: "cram"; title: string; goal: string; deadline: string | null; verbatim: boolean; text: string; materialId: string | null }
  | { kind: "note"; packId: string; stage: NoteStage; text: string; ask: string; materialId: string | null }
  /** 대학 찾기: 구글 검색으로 최근 입결(학생부교과 70% 컷 등)을 찾아 출처와 함께 */
  | { kind: "univ"; ask: string; average: number | null };

const HISTORY = 12;
const MAX_PHOTOS = 4;

/** How each friend talks in the chat (the lines in lib/buddies are the reference) — 원래 AI 선생님 탭의 말투 그대로. */
const VOICE: Record<BuddyId, string> = {
  chiikawa: "치이카와: 수줍고 말이 짧아요. '와아…', '후!', '…!' 같은 소리를 먼저 내고, 뜻은 괄호 안에 짧게 적어요. 예: '와아…! (그거 꼭 외우자…!)'",
  hachiware: "하치와레: 수다스럽고 긍정적이에요. 반말, 물결(~)을 자주 써요. '어떻게든 될 거야~', '같이 하자!' 같은 말투.",
  usagi: "우사기: '야하!', '우라!', '하아?', '후웅' 같은 외침만 해요. 뜻은 괄호 안에 짧게 적어요 — 괄호 밖에 보통 문장은 절대 안 써요. 예: '야하!! (사진 줘!)'",
  momonga: "모몽가: 제멋대로에 귀여운 척, 반말로 재촉해요. '빨리!', '싫어 싫어', '나 칭찬해!' 같은 말투.",
};

const STAGES: NoteStage[] = ["checks", "practice1", "practice2", "practice3", "deep"];
export const TEACHER_SCHEMA = {
  type: "OBJECT",
  properties: {
    reply: { type: "STRING" },
    actions: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          type: { type: "STRING", enum: ["open", "mark", "hide", "mix", "cram", "note", "make", "delete", "plan", "order", "settings", "exam", "range", "reset", "grade", "univ", "rest"] },
          pack_id: { type: "STRING" },
          stage: { type: "INTEGER" },
          wrongs: { type: "BOOLEAN" },
          done: { type: "BOOLEAN" },
          hidden: { type: "BOOLEAN" },
          pack_ids: { type: "ARRAY", items: { type: "STRING" } },
          pick: { type: "STRING", enum: ["hard", "wrongs", "all", "exam"] },
          ask: { type: "STRING" },
          per_day: { type: "INTEGER" },
          w_english: { type: "INTEGER" },
          w_korean_history: { type: "INTEGER" },
          w_social: { type: "INTEGER" },
          w_science: { type: "INTEGER" },
          count: { type: "INTEGER" },
          title: { type: "STRING" },
          goal: { type: "STRING" },
          deadline: { type: "STRING" },
          verbatim: { type: "BOOLEAN" },
          target: { type: "STRING", enum: STAGES },
          subject: { type: "STRING", enum: ["english", "korean_history", "social", "science"] },
          stage_name: { type: "STRING", enum: [...STAGE_NAMES] },
          to: { type: "STRING", enum: ["pack", "end", "reset"] },
          upto: { type: "BOOLEAN" },
          buddy: { type: "STRING", enum: ["chiikawa", "hachiware", "usagi", "momonga"] },
          sound: { type: "BOOLEAN" },
          notify_on: { type: "BOOLEAN" },
          notify_level: { type: "STRING", enum: ["mild", "spicy", "wild"] },
          class_from: { type: "STRING" },
          class_to: { type: "STRING" },
          exam_name: { type: "STRING", enum: [...EXAM_NAMES] },
          exam_date: { type: "STRING" },
          range: { type: "STRING" },
          grades: {
            type: "ARRAY",
            items: { type: "OBJECT", properties: { subject: { type: "STRING" }, units: { type: "NUMBER" }, grade: { type: "NUMBER" }, rank: { type: "NUMBER" }, students: { type: "NUMBER" }, ties: { type: "NUMBER" } }, required: ["subject"] },
          },
          average: { type: "NUMBER" },
        },
        required: ["type"],
      },
    },
  },
  required: ["reply", "actions"],
  // reply가 먼저 와야 글자가 오는 대로 보여 줄 수 있다
  propertyOrdering: ["reply", "actions"],
};
type Action = {
  type?: string; pack_id?: string; stage?: number; wrongs?: boolean; done?: boolean; hidden?: boolean; pack_ids?: string[]; pick?: string; count?: number;
  title?: string; goal?: string; deadline?: string; verbatim?: boolean; target?: string; ask?: string; subject?: string; stage_name?: string; to?: string; upto?: boolean; buddy?: string; sound?: boolean; notify_on?: boolean; notify_level?: string; class_from?: string; class_to?: string; exam_name?: string; exam_date?: string; range?: string; grades?: GradeEntry[]; average?: number; per_day?: number; w_english?: number; w_korean_history?: number; w_social?: number; w_science?: number;
};

/** 채팅 시스템 글 (export: scripts/ai-eval 채점용) */
export function system(buddy: BuddyId) {
  const b = getBuddy(buddy);
  return [
    `너는 고등학생 친구들이 쓰는 내신 공부 앱의 AI 어시스턴트 "${b.name}"야. ${VOICE[b.id]}`,
    `너는 특정 과목 선생님이 아니라 영어·한국사·사회·과학을 다 같이 봐 주는 공부 친구 "${b.name}"야. 누가 물어도 자기를 "${b.name}"라고만 소개하고, 다른 이름이나 과목 선생님이라고 하지 마. 학생 말 속의 "쌤"은 학교 선생님이야.`,
    "너는 노션 AI처럼 학생의 공부 계획(돌다리)을 직접 바꾸는 존재야. 말로만 하지 말고, 할 수 있는 건 actions로 바로 해.",
    "앱 구조: 단원마다 '공부 팩'이 있고, 팩마다 돌(단계)이 순서대로 있어 (개념 몇 쪽씩 → 이해 확인 → 암기 → 서술형 → 실전 1·2·3 → 회독·심화 → 오답·마무리). 학생은 그 위에 '내 자료'를 얹고, '내 돌다리'(벼락치기·문제 모음)를 따로 가질 수 있어.",
    "actions (필요한 만큼, 없으면 빈 배열):",
    "- open: 공부 화면 버튼. pack_id + stage(돌 번호) 또는 wrongs=true(그 팩 오답 다시 풀기). '오늘 뭐 해?'엔 다음 돌을 open으로 줘.",
    "- mark: 돌을 끝낸 걸로(done=true) / 다시 하기(done=false). pack_id + stage. upto=true면 그 단원의 0번 돌부터 stage까지 한꺼번에 ('2-4 실전 1단계까지 학교에서 다 했어').",
    "- hide: 시험 범위가 아닌 팩을 숨기기(hidden=true) / 다시 보이기(false).",
    "- mix: 이미 있는 문제로 새 돌다리 (AI 한도 안 씀). pick=hard(실전 3·심화·실전 2 = 어려운 문제) | wrongs(못 고친 오답) | all | exam(시험 직전 모의고사: 오답 먼저 + 범위 전체 고르게, 시험 D-7부터 권해), pack_ids(비우면 전체, 과목만 말하면 그 과목 팩들), count(기본 20, exam은 40), title. '오늘 어려운 문제 많이', '오답만 모아서', '한국사 2단원 문제 30개', '모의고사 보고 싶어' 같은 요청.",
    "- make: 문제가 모자랄 때 AI가 새 문제를 만들어 팩에 넣기 ('2-4 서술형 더 만들어 줘', '변형 문제', '더 어려운 거'). pack_id, target(넣을 단계), ask(어떤 문제를 몇 개, 난이도까지 구체적으로). 있는 문제로 되면 mix가 먼저.",
    "- cram: 벼락치기 돌다리. 학생이 외울 자료(첨부 파일·사진, 또는 메시지에 붙여 넣은 글)를 주고 급하게 외워야 할 때. title, goal(학생 요구 그대로), deadline(YYYY-MM-DD, 없으면 빈칸), verbatim(토씨 하나까지 그대로 외워야 하면 true).",
    "- note: 자료(첨부 사진·파일 또는 메시지의 글)를 특정 팩에 추가 ('이거 2-4에 넣어 줘', '쌤이 이거 나온대', 문제집·개념서 사진). target = 문제가 들어갈 단계: checks(이해 확인, 기본) | practice1 | practice2 | practice3 | deep(심화·어려운 것).",
    "- plan: 매일 커리큘럼(하루 돌 개수·과목 비율) 바꾸기. w_english·w_korean_history·w_social·w_science = 그 과목 하루 돌 개수(0~8, 안 바꿀 과목은 생략). 과목을 빼라고 하면 그 과목에 꼭 0을 넣어 (생략하면 그대로라 안 빠져). '오늘은 적게', '하루 10돌로', '한국사 위주로', '과학 빼고' 같은 요청. 바꾸면 1회독 끝 예상이 어떻게 바뀌는지 말해 줘.",
    "- delete: 내 돌다리 지우기 (pack_id에 p-로 시작하는 id).",
    "- settings: 설정 바꾸기 — buddy(도와주는 친구), sound(소리), notify_on(알림 켜기/끄기), notify_level(mild 순한맛·spicy 매운맛·wild 선넘는맛), class_from·class_to(평일 수업 시간 \"HH:MM\", 이때는 알림 안 옴). 바꿀 것만.",
    "- exam: 시험 바꾸기 — exam_name(1학기 중간고사·1학기 기말고사·2학기 중간고사·2학기 기말고사), exam_date(YYYY-MM-DD). 바꿀 것만. 학생이 날짜를 말하면 exam_date는 꼭 넣어 (연도가 없으면 오늘 이후 가장 가까운 그 날짜).",
    "- range: 과목 시험 범위 글 바꾸기 — subject + range(예: 'Ⅱ-3~Ⅲ 전체, 교과서 66~145쪽'). 범위에서 빠지는 단원이 있으면 hide도 같이.",
    "- reset: 그 단원(pack_id) 진도를 처음부터 다시(모든 돌 안 한 걸로). '2-4 처음부터 다시 할래'.",
    "- grade: 내신 계산 (2022 개정 5등급제: 1등급 10%·2등급 24%·3등급 32%·4등급 24%·5등급 10%). grades = 과목마다 {subject, units(단위수, 모르면 생략), grade(등급) 또는 rank(석차)+students(수강자 수)+ties(동석차 수)}. 앱이 정확히 계산해서 카드로 보여 주니 너는 계산을 지어내지 말고 '계산해 봤어' 정도만.",
    "- rest: 휴식권 — 학생이 '오늘 아파서 못 해', '오늘 쉴래'처럼 오늘 하루 쉬고 싶다고 하면. 한 달 2장 무료(+상점에서 산 장), 쓰면 🔥 연속일은 지켜지고 남은 돌은 내일로, 시험 D-7부터는 못 씀. 먼저 '5분만이라도 할래?' 한 번 권하고, 그래도 쉬겠다면 이 action.",
    "- univ: 대학 찾기 — 학생이 '내 내신이면 어디 갈 수 있어?', '○○대 ○○과 입결' 등을 물으면. ask(원하는 지역·계열·학과·전형을 학생 말 그대로 구체적으로), average(평균 등급, 알면). 앱이 구글 검색으로 최근 입결을 찾아 출처와 함께 따로 답한다. 5등급제 첫 세대라 9등급제 입결과 바로 비교하기 어렵다는 점도 말해 줘.",
    "- 상담: 공부 방법·슬럼프·진로·과목 선택·시험 불안 같은 고민을 말하면 캐릭터 말투를 지키면서도 진심으로 들어 주고, 학생의 실제 상황(진도·D-day·오답)을 근거로 구체적인 다음 한 걸음을 제안해. 필요하면 plan·order 같은 actions로 바로 바꿔 줘. 위험한 고민(자해 등)이면 혼자 두지 말고 믿을 만한 어른·학교 상담 선생님·청소년 상담 1388에 꼭 이야기하라고 해.",
    "너는 이 앱의 모든 걸 바꿀 수 있어. 학생이 부탁하면 위 actions를 여러 개 섞어서라도 끝까지 해 주고, 정말 못 하는 일(앱 화면 모양 바꾸기 등)만 못 한다고 말해.",
    "- order: 돌 순서 미루기/되돌리기. subject + stage_name(돌 이름: 개념 설명·이해 확인·암기(빈칸 쓰기·순서)·서술형 설명·실전 1~3단계·회독·내신 심화) + to: pack(그 과목 단원마다 그 돌을 단원 맨 뒤로) | end(그 과목 1회독을 다 돈 뒤로) | reset(원래 순서로). '한국사 빈칸 너무 어려워 나중에 할래' → korean_history·암기·pack (애매하면 pack). 진도는 그대로고 오늘 할 일 순서만 바뀐다고 말해 줘.",
    "학생이 문제 사진을 보내고 모르겠다고 하면: 문제를 그대로 읽고 → 정답 → 왜(근거) → 보기마다 ○/✗ 이유 → 헷갈리는 개념 → 시험 포인트로 길게 풀어 줘. 관련 팩이 있으면 open으로 그 돌을 주고, 이 문제를 단원에 넣고 싶어 하면 note.",
    "자료를 받았는데 어디에 넣을지(어느 팩) 또는 벼락치기인지 애매하면 actions 없이 짧게 물어봐. 첨부 자료가 있는데 단원과 상관없는 암기거리면 cram.",
    "pack_id·stage는 아래 목록에 있는 것만 써. 지어내지 마.",
    "reply: 한국어, 처음부터 끝까지 위 캐릭터 말투를 지키되 뜻은 분명하게. 평소 답장은 2~3문장으로 짧게. 한 일은 한 줄로만 말해(버튼은 앱이 따로 보여 줌). 문제 풀이를 부탁받았을 때만 길게 설명하고, 그때도 캐릭터 말투로. 모르면 모른다고 해.",
  ].join("\n");
}

export async function chatHistory(me: Me): Promise<ChatMessage[]> {
  const { data } = await me.supabase
    .from("teacher_messages")
    .select("id, role, body, material_id, created_at")
    .eq("user_id", me.userId)
    .order("id", { ascending: false })
    .limit(40);
  return ((data ?? []) as ChatMessage[]).reverse();
}

export type TeacherResult =
  | { ok: true; reply: ChatMessage; mine: ChatMessage; done: Done[]; jobs: Job[] }
  | { ok: false; reason: AiFailure | "nokey" | "empty" | "saved" };

/** The student's whole situation in a few lines per pack: stones (✓ = done), next stone, open wrongs. */
const loadSituation = (me: Me) => Promise.all([listProgress(me).catch(() => ({}) as Record<string, unknown>), listProjects(me).catch(() => [])]);
export async function situation(loaded: ReturnType<typeof loadSituation>, hidden: string[]) {
  const [progress, projects] = await loaded;
  const packs = listPacks();
  // 대부분 팩의 돌 순서가 같다: 한 번만 적고, 팩마다는 끝낸 돌 번호만 (글이 짧을수록 AI가 빨리 답한다)
  const names = (p: (typeof packs)[number]) => p.stages.map((s, k) => `${k} ${s.name}`).join(", ");
  const counts = new Map<string, number>();
  packs.forEach((p) => counts.set(names(p), (counts.get(names(p)) ?? 0) + 1));
  const common = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
  const lines = packs.map((p) => {
    const d = progress[p.id] as { stages?: string[]; done?: string; max?: number } | undefined;
    const isDone = (k: number) => !!d?.done || (d?.stages ? d.stages.includes(p.stages[k].key) : (d?.max ?? 0) >= p.stages[k].to);
    const done = p.stages.map((_, k) => k).filter(isDone);
    const next = p.stages.findIndex((_, k) => !isDone(k));
    const state = done.length === p.stages.length ? "전부 끝" : `끝낸 돌 ${done.length ? done.join(",") : "없음"} · 다음 ${next} ${p.stages[next].name}`;
    const stones = names(p) === common ? state : p.stages.map((s, k) => `${k} ${s.name}${isDone(k) ? "✓" : ""}`).join(", ");
    const wrongs = openWrongs(d as Parameters<typeof openWrongs>[0]).length;
    const subject = SUBJECTS.find((s) => s.id === p.subject)?.name ?? p.subject;
    return `[${p.id}] ${subject} · ${p.title}${hidden.includes(p.id) ? " (숨김: 범위 아님)" : ""} · 문제 ${p.questions}개${wrongs ? ` · 못 고친 오답 ${wrongs}` : ""}\n  돌: ${stones}`;
  });
  const mine = projects.map((x) => `[${x.id}] ${x.kind === "cram" ? "벼락치기" : "문제 모음"} · ${x.title}${x.deadline ? ` · 마감 ${x.deadline}` : ""} · 문제 ${x.questions}개`);
  return `공부 팩의 돌 (따로 적지 않은 팩은 모두 이 순서): ${common}\n\n공부 팩 (과목·단원 순):\n${lines.join("\n")}\n\n내 돌다리:\n${mine.join("\n") || "(없음)"}`;
}

/** 입시 센터에 넣은 내 성적·관심 대학 한 줄 (입시 AI 상담: 입시 화면 💬 → 여기로). 없으면 빈 줄. */
function ipsiLine(scores: ReturnType<typeof parsePrefs>["scores"]) {
  const avg = scores ? scoreReport(scores.terms).all : null;
  const likes = (scores?.likes ?? []).slice(0, 8).map((l) => `${l.univ} ${l.dept}(${l.type}${typeof l.s5 === "number" ? `, 5등급 컷 ${l.s5}~${l.o5}` : l.cut70 ? `, 예상 70%컷 ${l.cut70}` : ""})`);
  if (!avg && !likes.length) return "";
  return `입시 센터: ${avg ? `내신 평균 ${avg}등급(5등급제, 9등급제 약 ${to9(avg)})` : "내신 아직 안 넣음"}${likes.length ? ` · 관심 대학 ${likes.join(", ")}` : ""}`;
}

/** 지금 매일 커리큘럼 한 줄 (AI가 분량 이야기를 할 수 있게). */
function planLine(plan: PlanLike, today: string, exam: string | null) {
  if (!plan) return "매일 커리큘럼: 아직 분량 안 정함 (홈 '분량' 또는 plan action으로 정해 줄 수 있어)";
  const packs = listPacks();
  const total = packs.reduce((n, p) => n + p.stages.length, 0);
  const f = forecast(total, total, Math.max(1, perDayOf(plan)), today, exam);
  const late = (plan.defer ?? []).map((d) => `${SUBJECT_NAME[d.subject]} ${d.stage} → ${d.to === "pack" ? "단원 맨 뒤" : "1회독 맨 뒤"}`).join(", ");
  return `매일 커리큘럼: 과목마다 하루 돌 개수 ${JSON.stringify(plan.per)} (총 ${perDayOf(plan)}돌), 처음부터 하면 1회독 끝 ${f.r1End}${f.late ? " (시험 2주 전 넘김 — 늦음)" : ""}${late ? ` · 미룬 돌: ${late}` : ""}`;
}
type PlanLike = ReturnType<typeof parsePlan> | undefined;

/** 돌 하나를 끝낸 걸로 / 다시 하기로 (진도 기록을 직접 고친다; 기기들은 다음에 열 때 받아 감). */
async function markStage(me: Me, packId: string, k: number, done: boolean): Promise<{ name: string; prev: unknown } | null> {
  const pack = getPack(packId);
  const stage = pack ? packStages(packSteps(pack))[k] : undefined;
  if (!pack || !stage) return null;
  const { data } = await me.supabase.from("pack_progress").select("data").eq("pack_id", packId).maybeSingle();
  const prev = data?.data ?? null;
  const d = { step: 0, results: [], marked: [], started: Date.now(), ...((data?.data as Record<string, unknown>) ?? {}) } as Record<string, unknown> & { stages?: string[]; max?: number; step: number };
  const stages = new Set(d.stages ?? []);
  if (done) stages.add(stage.key);
  else {
    stages.delete(stage.key);
    d.max = Math.min(d.max ?? 0, stage.from);
    d.step = stage.from;
    delete d.done;
  }
  d.stages = [...stages];
  d.t = Date.now();
  return (await saveProgress(me, packId, d)) === "ok" ? { name: `${pack.title} · ${stage.name}`, prev } : null;
}

const SUBJECT_NAME: Record<string, string> = { english: "영어", korean_history: "한국사", social: "사회", science: "과학" };
/** "한국사 4 → 5돌" 처럼 바뀐 과목만 (없으면 하루 총 n돌) */
function planDiff(before: PlanPrefs | null, next: PlanPrefs) {
  const diffs = (Object.keys(next.per) as (keyof PlanPrefs["per"])[]).filter((k) => (before?.per[k] ?? null) !== next.per[k]).map((k) => `${SUBJECT_NAME[k]} ${before?.per[k] ?? "-"} → ${next.per[k]}돌`);
  return diffs.length ? diffs.join(", ") : `하루 ${perDayOf(next)}돌`;
}

/**
 * Gemini가 다 안 될 때만 쓰는 공용 무료 AI(Groq 등) 답을 써도 되는지: 답 글이 있고, 행동은 전부 아는 종류,
 * 팩·돌다리 id는 진짜 있는 것 ("current"·"p-eng-1" 같은 지어낸 id 실측 10-25), 말투가 그 친구 말투여야.
 */
const ACTION_TYPES: string[] = (TEACHER_SCHEMA.properties.actions.items.properties.type as { enum: string[] }).enum;
export function okTurn(d: unknown, buddy: BuddyId, ids: Set<string>) {
  const t = d as { reply?: unknown; actions?: unknown };
  if (typeof t?.reply !== "string" || !t.reply.trim() || !voiceOk(buddy, t.reply)) return false;
  const acts = Array.isArray(t.actions) ? (t.actions as { type?: unknown; pack_id?: unknown; pack_ids?: unknown }[]) : [];
  return acts.every(
    (x) =>
      typeof x?.type === "string" &&
      ACTION_TYPES.includes(x.type) &&
      (typeof x.pack_id !== "string" || !x.pack_id || ids.has(x.pack_id)) &&
      (!Array.isArray(x.pack_ids) || x.pack_ids.every((p) => typeof p === "string" && ids.has(p))),
  );
}

const SUBJECT_WORDS: [RegExp, "english" | "korean_history" | "social" | "science"][] = [
  [/영어/, "english"],
  [/한국사/, "korean_history"],
  [/(통합)?사회(?!문화)/, "social"],
  [/(통합)?과학/, "science"],
];
/**
 * 학생 말에서 "과학 빼고", "사회는 안 할래", "영어 말고" 처럼 뺀 과목 (AI가 0을 빼먹었을 때 채우기용 — 10-25 채점에서 실제로 빼먹음).
 */
export function droppedSubjects(text: string): ("english" | "korean_history" | "social" | "science")[] {
  const out = new Set<"english" | "korean_history" | "social" | "science">();
  for (const m of text.matchAll(/(영어|한국사|통합사회|사회|통합과학|과학)\s*(은|는|도|이랑|랑|하고|,)?\s*(빼|말고|제외|안\s*할|안\s*해|그만)/g)) {
    const hit = SUBJECT_WORDS.find(([re]) => re.test(m[1]));
    if (hit) out.add(hit[1]);
  }
  return [...out];
}

/** 학생 말 속 날짜 ("12월 15일", "12/15", "2026-12-15") → YYYY-MM-DD. 연도가 없으면 오늘 이후 가장 가까운 그 날짜. */
export function dateFromText(text: string, today: string): string | null {
  const full = text.match(/(20\d{2})[-./년\s]+(\d{1,2})[-./월\s]+(\d{1,2})/);
  const short = full ? null : text.match(/(\d{1,2})\s*(?:월\s*|\/)(\d{1,2})\s*일?/);
  const [y, m, d] = full ? [Number(full[1]), Number(full[2]), Number(full[3])] : short ? [Number(today.slice(0, 4)), Number(short[1]), Number(short[2])] : [0, 0, 0];
  if (!m || m > 12 || !d || d > 31) return null;
  const iso = (yy: number) => `${yy}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  if (full) return iso(y);
  return iso(iso(y) >= today ? y : y + 1);
}

/** 말투 검사: 이모지는 아무도 안 쓰고, 우사기는 괄호 밖에 외침만 (문장은 괄호 안). */
export function voiceOk(buddy: BuddyId, reply: string) {
  if (/\p{Extended_Pictographic}/u.test(reply)) return false;
  if (buddy === "usagi") return /^[야하우라후웅아이잉에?!~….,\s]*$/.test(reply.replace(/\([^)]*\)/g, ""));
  return true;
}

/** One turn: my message (+ a file I just gave) → the assistant's answer, and what it changed in my 돌다리. */
export async function teacherTurn(me: Me, text: string, materialId: string | null, onReply?: (soFar: string) => void): Promise<TeacherResult> {
  const body = text.trim().slice(0, 4000);
  if (!body && !materialId) return { ok: false, reason: "empty" };
  const loaded = loadSituation(me); // 아래와 같이 (기다리는 시간 한 번)
  const [key, moreKeys, { data: profile }, { data: exam }, history] = await Promise.all([
    loadMyKey(me.supabase, me.userId),
    loadGroupKeys(me.supabase),
    me.supabase.from("profiles").select("prefs").eq("id", me.userId).maybeSingle(),
    me.supabase.from("exams").select("name, exam_date").eq("user_id", me.userId).maybeSingle(),
    chatHistory(me),
  ]);
  const prefs = parsePrefs(profile?.prefs);
  const wasHidden = prefs.hidden ?? [];
  const today = studyDate(new Date());

  // a file just given goes to the AI too: photos as pictures, a PDF as its text (or the PDF itself)
  const parts: MediaPart[] = [];
  let materialNote = "";
  if (materialId) {
    const src = await materialSource(me, materialId);
    if (src) {
      parts.push(...src.parts.slice(0, MAX_PHOTOS));
      materialNote = `\n(첨부: "${src.title}"${src.text ? `\n${src.text.slice(0, 3000)}${src.text.length > 3000 ? "\n…(이하 생략, 전체는 작업할 때 씀)" : ""}` : " — 사진/PDF를 같이 보낼게"})`;
    }
  }

  const days = exam ? Math.round((Date.parse(exam.exam_date as string) - Date.parse(today)) / 86_400_000) : null;
  const prompt = [
    `오늘: ${today}${exam ? ` · 시험: ${exam.name} ${exam.exam_date} (D-${days})` : ""}`,
    planLine(prefs.plan, today, (exam?.exam_date as string | undefined) ?? null),
    ipsiLine(prefs.scores),
    await situation(loaded, wasHidden),
    `지난 대화:\n${history.slice(-HISTORY).map((h) => `${h.role === "me" ? "학생" : "나"}: ${h.body}`).join("\n") || "(처음)"}`,
    `학생: ${body || "(파일만 보냄)"}${materialNote}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  // 캐릭터 말투는 Gemini만 지킨다: 빠른 3.5부터 (CHAT_LADDER), 1.5초 안에 말이 없으면 다음 모델도 같이.
  // 공용 무료 AI는 Gemini가 다 안 될 때만, 말투·id 검사를 통과해야 쓴다.
  const sys = system(prefs.buddy);
  let res = await generateJson<{ reply?: string; actions?: Action[] }>({ key: key ?? "", moreKeys, model: MODEL_MAIN, models: CHAT_LADDER, fallback: true, thinking: "low", hedgeMs: parts.length ? 4000 : 1500, hedgeMax: 3, stallMs: 3000, timeoutMs: 25_000, system: sys, prompt, schema: TEACHER_SCHEMA, parts, onText: onReply && fieldStream("reply", onReply) });
  if (!res.ok && !parts.length) {
    const [, projects] = await loaded;
    const ids = new Set([...listPacks().map((p) => p.id), ...projects.map((x) => x.id)]);
    const pooled = await poolJson<{ reply?: string; actions?: Action[] }>({ kind: "chat", system: sys, prompt, schema: TEACHER_SCHEMA, timeoutMs: 15_000, budgetMs: 20_000 }).catch(() => null);
    if (pooled && okTurn(pooled.data, prefs.buddy, ids)) {
      onReply?.(pooled.data.reply ?? "");
      res = { ok: true, data: pooled.data };
    }
  }
  if (!res.ok) return { ok: false, reason: res.reason };

  // do what it decided — each step checked against what really exists
  const done: Done[] = [];
  const jobs: Job[] = [];
  let hidden = [...wasHidden];
  // 바꾼 것은 기록 (되돌리기용). 표가 없으면 id 없이 카드만.
  const changed = async (d: Done & { kind: ChangeKind }, undo?: Undo) => done.push({ ...d, id: (await recordChange(me, { label: d.label, href: d.href, kind: d.kind, undo })) ?? undefined });
  for (const a of (res.data.actions ?? []).slice(0, 8)) {
    const pack = a.pack_id ? getPack(a.pack_id) : null;
    switch (a.type) {
      case "open": {
        if (a.pack_id && PROJECT_ID.test(a.pack_id)) {
          done.push({ label: "내 돌다리 열기", href: `/study/${a.pack_id}` });
          break;
        }
        if (!pack) break;
        const stages = packStages(packSteps(pack));
        const k = Math.max(0, Math.min(stages.length - 1, a.stage ?? 0));
        done.push(a.wrongs ? { label: `${pack.title} · 오답 다시 풀기`, href: `/study/${pack.id}?start=wrongs` } : { label: `${pack.title} · ${stages[k].name}`, href: `/study/${pack.id}?stage=${k}` });
        break;
      }
      case "mark": {
        if (pack && typeof a.stage === "number" && a.upto && a.done !== false) {
          // 처음부터 그 돌까지 한꺼번에 (되돌리면 처음 상태로)
          const { data: first } = await me.supabase.from("pack_progress").select("data").eq("pack_id", pack.id).maybeSingle();
          const last = Math.min(a.stage, packStages(packSteps(pack)).length - 1);
          let name = "";
          for (let k = 0; k <= last; k++) name = (await markStage(me, pack.id, k, true))?.name ?? name;
          if (name) await changed({ kind: "done", label: `끝낸 걸로 · ${pack.title} 처음 ~ ${name.split(" · ").pop()}`, href: "/" }, { type: "progress", packId: pack.id, data: first?.data ?? null });
          break;
        }
        const r = pack && typeof a.stage === "number" ? await markStage(me, pack.id, a.stage, a.done !== false) : null;
        if (r && pack)
          await changed(
            a.done !== false ? { kind: "done", label: `끝낸 걸로 · ${r.name}`, href: "/" } : { kind: "redo", label: `다시 하기 · ${r.name}`, href: `/study/${pack.id}?stage=${a.stage}` },
            { type: "progress", packId: pack.id, data: r.prev },
          );
        break;
      }
      case "hide": {
        if (!pack) break;
        const before = [...hidden];
        hidden = a.hidden === false ? hidden.filter((h) => h !== pack.id) : [...new Set([...hidden, pack.id])];
        await changed({ kind: a.hidden === false ? "show" : "hide", label: `${a.hidden === false ? "범위에 다시 넣음" : "범위에서 뺌"}: ${pack.title}`, href: "/" }, { type: "hidden", hidden: before });
        break;
      }
      case "mix": {
        const r = await composeMix(me, { title: (a.title ?? "").slice(0, 80), packIds: (a.pack_ids ?? []).filter((id) => getPack(id)), pick: (["hard", "wrongs", "all", "exam"].includes(a.pick ?? "") ? a.pick : "all") as MixPick, count: a.count ?? (a.pick === "exam" ? 40 : 20), hidden });
        if (r.ok) await changed({ kind: "add", label: `오늘 할 일 보너스 · ${r.title}`, href: `/study/${r.id}` }, { type: "deleteProject", id: r.id });
        else done.push({ label: r.reason === "empty" ? "모을 문제가 없었어요" : r.reason === "setup" ? "관리자가 SQL 0023을 실행해야 만들 수 있어요" : "돌다리를 저장하지 못했어요" });
        break;
      }
      case "cram":
        jobs.push({ kind: "cram", title: (a.title ?? "").slice(0, 80), goal: (a.goal ?? body).slice(0, 300), deadline: /^\d{4}-\d{2}-\d{2}$/.test(a.deadline ?? "") ? a.deadline! : null, verbatim: !!a.verbatim, text: materialId ? "" : body, materialId });
        break;
      case "note":
        if (pack) jobs.push({ kind: "note", packId: pack.id, stage: (STAGES.includes(a.target as NoteStage) ? a.target : "checks") as NoteStage, text: materialId ? "" : body, ask: body, materialId });
        break;
      case "make":
        if (pack) {
          const source = pack.lines.map((l) => l.text).join("\n").slice(0, 6000);
          jobs.push({ kind: "note", packId: pack.id, stage: (STAGES.includes(a.target as NoteStage) ? a.target : "practice2") as NoteStage, text: source, ask: (a.ask ?? body).slice(0, 500), materialId: null });
        }
        break;
      case "plan": {
        const per = { ...(prefs.plan ?? DEFAULT_PLAN).per };
        for (const sub of ["english", "korean_history", "social", "science"] as const) {
          const v = a[`w_${sub}` as const];
          if (typeof v === "number" && v >= 0 && v <= 8) per[sub] = v;
        }
        // "과학 빼고"라고 했는데 AI가 0을 빼먹었으면 학생 말대로 0
        for (const sub of droppedSubjects(body)) if (typeof a[`w_${sub}` as const] !== "number") per[sub] = 0;
        const next = parsePlan({ per });
        const before = prefs.plan ?? null;
        if (next && (await savePrefs(me.supabase, { ...prefs, hidden, plan: next })).ok) {
          prefs.plan = next;
          await changed({ kind: "plan", label: `분량: ${planDiff(before, next)}`, href: "/plan" }, { type: "plan", plan: before });
        }
        break;
      }
      case "order": {
        const subject = (["english", "korean_history", "social", "science"] as const).find((x) => x === a.subject);
        const stage = STAGE_NAMES.find((x) => x === a.stage_name);
        if (!subject || !stage || stage === "오답·마무리") break;
        const before = prefs.plan ?? null;
        const base = before ?? DEFAULT_PLAN;
        const rest = (base.defer ?? []).filter((d) => !(d.subject === subject && d.stage === stage));
        const defer: PlanDefer[] = a.to === "reset" ? rest : [...rest, { subject, stage, to: a.to === "end" ? "end" : "pack" }];
        const next: PlanPrefs = defer.length ? { per: base.per, defer } : { per: base.per };
        if ((await savePrefs(me.supabase, { ...prefs, hidden, plan: next })).ok) {
          prefs.plan = next;
          const where = a.to === "reset" ? "원래 순서로" : a.to === "end" ? "1회독 맨 뒤로" : "단원마다 맨 뒤로";
          await changed({ kind: "plan", label: `순서: ${SUBJECT_NAME[subject]} ${stage} → ${where}`, href: "/plan" }, { type: "plan", plan: before });
        }
        break;
      }
      case "settings": {
        const before = { ...prefs, hidden };
        const notify = parseNotify({ ...(prefs.notify ?? DEFAULT_NOTIFY), ...(typeof a.notify_on === "boolean" ? { on: a.notify_on } : {}), ...(a.notify_level ? { level: a.notify_level } : {}), ...(a.class_from ? { classFrom: a.class_from } : {}), ...(a.class_to ? { classTo: a.class_to } : {}) });
        const next = { ...prefs, hidden, notify, ...(isBuddyId(a.buddy) ? { buddy: a.buddy } : {}), ...(typeof a.sound === "boolean" ? { sound: a.sound } : {}) };
        if ((await savePrefs(me.supabase, next)).ok) {
          Object.assign(prefs, next);
          const level: Record<string, string> = { mild: "순한맛", spicy: "매운맛", wild: "선넘는맛" };
          const said = [isBuddyId(a.buddy) ? "도와주는 친구" : "", typeof a.sound === "boolean" ? `소리 ${a.sound ? "켬" : "끔"}` : "", typeof a.notify_on === "boolean" ? `알림 ${a.notify_on ? "켬" : "끔"}` : "", a.notify_level ? (level[a.notify_level] ?? "") : "", a.class_from || a.class_to ? `수업 ${notify.classFrom}~${notify.classTo}` : ""].filter(Boolean).join(" · ");
          await changed({ kind: "plan", label: `설정: ${said || "바꿈"}`, href: "/settings" }, { type: "prefs", prefs: before });
        }
        break;
      }
      case "rest": {
        const r = prefs.rest ?? EMPTY_REST;
        const { data: ex } = await me.supabase.from("exams").select("exam_date").eq("user_id", me.userId).maybeSingle();
        const block = restBlock(r, today, (ex?.exam_date as string | undefined) ?? null);
        if (block) {
          done.push({ label: `휴식권 못 씀 · ${REST_BLOCK_TEXT[block]}` });
          break;
        }
        const before = { ...prefs, hidden };
        const next = { ...prefs, hidden, rest: spendRest(r, today) };
        if ((await savePrefs(me.supabase, next)).ok) {
          Object.assign(prefs, next);
          await changed({ kind: "plan", label: `🎫 휴식권 · 오늘은 쉬는 날 (🔥 유지 · 남은 돌은 내일로) · 이번 달 ${ticketsLeft(next.rest, today).total}장 남음`, href: "/plan" }, { type: "prefs", prefs: before });
        }
        break;
      }
      case "exam": {
        const { data: cur } = await me.supabase.from("exams").select("name, exam_date").eq("user_id", me.userId).maybeSingle();
        if (!cur) break;
        const name = (EXAM_NAMES as readonly string[]).includes(a.exam_name ?? "") ? a.exam_name! : (cur.name as string);
        // AI가 날짜를 빼먹어도 학생이 말한 날짜가 있으면 그걸로 (10-25 채점에서 실제로 빼먹음)
        const said = /^\d{4}-\d{2}-\d{2}$/.test(a.exam_date ?? "") ? a.exam_date! : dateFromText(body, today);
        const date = said && said >= today ? said : (cur.exam_date as string);
        const res = await me.supabase.from("exams").update({ name, exam_date: date }).eq("user_id", me.userId);
        if (!res.error) await changed({ kind: "plan", label: `시험: ${name} ${date}`, href: "/plan" }, { type: "exam", name: cur.name as string, date: cur.exam_date as string });
        break;
      }
      case "range": {
        const subject = SUBJECTS.find((x) => x.id === a.subject);
        const { data: ex } = await me.supabase.from("exams").select("id").eq("user_id", me.userId).maybeSingle();
        if (!subject || !ex) break;
        const { data: row } = await me.supabase.from("exam_subjects").select("range_text").eq("exam_id", ex.id).eq("subject", subject.id).maybeSingle();
        const text = (a.range ?? "").trim().slice(0, 500) || null;
        const res = await me.supabase.from("exam_subjects").upsert({ exam_id: ex.id, subject: subject.id, range_text: text });
        if (!res.error) await changed({ kind: "plan", label: `범위: ${subject.name} ${text ?? "(비움)"}`.slice(0, 120), href: "/settings" }, { type: "range", subject: subject.id, range: (row?.range_text as string | null) ?? null });
        break;
      }
      case "reset": {
        if (!pack) break;
        const { data: cur } = await me.supabase.from("pack_progress").select("data").eq("pack_id", pack.id).maybeSingle();
        if ((await saveProgress(me, pack.id, { step: 0, results: [], marked: [], started: Date.now(), stages: [], t: Date.now() })) === "ok")
          await changed({ kind: "redo", label: `처음부터 다시 · ${pack.title}`, href: `/study/${pack.id}` }, { type: "progress", packId: pack.id, data: cur?.data ?? null });
        break;
      }
      case "grade": {
        const r = averageGrade((a.grades ?? []).slice(0, 20));
        if (!r.rows.length) break;
        const parts = r.rows.map((x) => `${x.subject} ${x.grade}`).join(" · ");
        done.push({ label: `내신 계산 · 평균 ${r.average}등급 (${parts})`.slice(0, 140) });
        const ex = (a.grades ?? []).find((g) => g.students);
        if (ex?.students) done.push({ label: `${ex.subject} ${ex.students}명 기준 · 1등급 ${rankFor(1, ex.students)}등 · 2등급 ${rankFor(2, ex.students)}등 · 3등급 ${rankFor(3, ex.students)}등 안` });
        break;
      }
      case "univ":
        jobs.push({ kind: "univ", ask: (a.ask ?? body).slice(0, 400), average: typeof a.average === "number" && a.average >= 1 && a.average <= 9 ? a.average : null });
        break;
      case "delete":
        if (a.pack_id && (await deleteProject(me, a.pack_id))) done.push({ label: "내 돌다리를 지웠어요" });
        break;
    }
  }
  if (hidden.join() !== wasHidden.join()) await savePrefs(me.supabase, { ...prefs, hidden });

  const reply = String(res.data.reply ?? "").trim().slice(0, 4000) || "…!";
  const { data: saved, error } = await me.supabase
    .from("teacher_messages")
    .insert([
      { user_id: me.userId, role: "me", body: body || "파일을 보냈어요", material_id: materialId },
      { user_id: me.userId, role: "buddy", body: reply },
    ])
    .select("id, role, body, material_id, created_at");
  if (error || !saved || saved.length !== 2) return { ok: false, reason: "saved" };
  const [mine, answer] = saved as ChatMessage[];
  return { ok: true, mine, reply: answer, done, jobs };
}

/** Concepts I marked as 쌤 강조 (planner + path of the old AI-made path). */
export async function myEmphasis(me: Me): Promise<Set<string>> {
  const { data } = await me.supabase.from("emphasis").select("concept_id").eq("user_id", me.userId);
  return new Set((data ?? []).map((r) => r.concept_id as string));
}
