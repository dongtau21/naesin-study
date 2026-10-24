// 알림(홈 화면 앱 푸시): 언제 무슨 말을 보낼지 고르는 순수 로직. 보내기는 api/push/tick.
// 기획 2026-10-17: 마스코트 없이 글자만, 기본 매운맛, 하루 최대 8개, 수업 중 X, 공부 시작하면 그날 독촉 중단.
// 문구는 docs/research/2026-10-17-roast-copy.md 기준 — 공부 안 한 '행동'만 긁고 외모·가족·건강은 안 건드림.

export type NotifyLevel = "mild" | "spicy" | "wild";
export const NOTIFY_LEVELS: { id: NotifyLevel; name: string }[] = [
  { id: "mild", name: "순한맛" },
  { id: "spicy", name: "매운맛" },
  { id: "wild", name: "선넘는맛" },
];

export type NotifyPrefs = {
  on: boolean;
  level: NotifyLevel;
  /** 평일 수업 시간(이때는 안 보냄), "HH:MM" */
  classFrom: string;
  classTo: string;
};
export const DEFAULT_NOTIFY: NotifyPrefs = { on: false, level: "spicy", classFrom: "08:00", classTo: "16:30" };
export const MAX_PER_DAY = 8;
/** 알림 사이 최소 간격(분) */
export const MIN_GAP_MIN = 60;

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
export function parseNotify(raw: unknown): NotifyPrefs {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    on: r.on === true,
    level: r.level === "mild" || r.level === "spicy" || r.level === "wild" ? r.level : DEFAULT_NOTIFY.level,
    classFrom: typeof r.classFrom === "string" && HHMM.test(r.classFrom) ? r.classFrom : DEFAULT_NOTIFY.classFrom,
    classTo: typeof r.classTo === "string" && HHMM.test(r.classTo) ? r.classTo : DEFAULT_NOTIFY.classTo,
  };
}

/** 앱이 알려 둔 오늘 상황 (홈의 오늘 할 일에서 매번 갱신) */
export type NotifyState = {
  /** 이 숫자들이 해당하는 공부 날짜 */
  day: string;
  done: number;
  total: number;
  /** 지금 분량이면 1회독 끝이 시험 2주 전보다 늦음 */
  behind: boolean;
  /** 시험 날짜 (없으면 null) */
  exam: string | null;
  /** 오늘 휴식권을 씀 → 그날은 독촉 안 함 */
  rest?: boolean;
};

export type NotifyInput = {
  /** 지금 (한국 시각 기준 계산은 함수 안에서) */
  now: Date;
  prefs: NotifyPrefs;
  state: NotifyState | null;
  /** 오늘(새벽 4시 기준) 공부 기록이 하나라도 있음 — 타이머·문제·돌 */
  studiedToday: boolean;
  studiedYesterday: boolean;
  /** 오늘 이미 보낸 알림 종류들 */
  sentKinds: string[];
  lastSentAt: Date | null;
  /** 이번 주 대결에서 나보다 앞선 친구 (없으면 null) */
  rival: { name: string; gap: number } | null;
};

export type NotifyKind = "morning" | "start" | "rival" | "behind" | "remain" | "dday" | "last" | "test" | "poke";
export type Notice = { kind: NotifyKind; title: string; body: string; url: string };

/** 한국 시각 (시·분, 요일 0=일) */
export function kstClock(now: Date): { day: string; min: number; weekday: number } {
  const k = new Date(now.getTime() + 9 * 3600_000);
  return { day: k.toISOString().slice(0, 10), min: k.getUTCHours() * 60 + k.getUTCMinutes(), weekday: k.getUTCDay() };
}
const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
/** 공부 날짜: 새벽 4시 전은 어제 (lib/setup studyDate와 같음) */
const studyDay = (now: Date) => new Date(now.getTime() + 9 * 3600_000 - 4 * 3600_000).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/** 지금 보내도 되는 시간인가: 밤 11시~아침 7시 X, 평일 수업 시간 X */
export function quietNow(now: Date, prefs: NotifyPrefs): boolean {
  const { min, weekday } = kstClock(now);
  if (min >= 23 * 60 || min < 7 * 60) return true;
  const school = weekday >= 1 && weekday <= 5;
  return school && min >= toMin(prefs.classFrom) && min < toMin(prefs.classTo);
}

type Copy = Record<NotifyLevel, string[]>;
const COPY: Record<Exclude<NotifyKind, "test" | "poke">, Copy> = {
  morning: {
    mild: ["어제는 쉬었네요. 오늘 다시 시작해요"],
    spicy: ["어제 0분. 오늘도 0분이면 나 진짜 화낸다"],
    wild: ["어제 뭐 했냐? 쇼츠? 웹툰? 그거 시험에 나오냐?"],
  },
  start: {
    mild: ["오늘 돌 {N}개 남았어요. 하나만 먼저 해요", "학교 끝! 오늘 돌 {N}개, 하나만 하고 쉬어요"],
    spicy: ["오늘 돌 {N}개. 아직 하나도 안 했다", "학교 끝났지? 돌 {N}개. 하나 12분이야. 변명 없음"],
    wild: ["돌 {N}개 그대로임. 오늘도 쇼츠 보는 날이야?", "학교 끝나고 폰만 보는 거 다 보임 ㅋ 돌 {N}개 남았다"],
  },
  rival: {
    mild: ["{친구}가 이번 주 대결에서 {M}점 앞서요. 따라잡아 봐요"],
    spicy: ["{친구}한테 {M}점 지는 중. 오늘 안 하면 더 벌어짐"],
    wild: ["{친구}한테 {M}점 발리는 중 ㅋㅋ 그냥 항복할 거야?"],
  },
  behind: {
    mild: ["지금 분량이면 1회독이 시험 2주 전보다 늦게 끝나요. 오늘 조금만 더 해요"],
    spicy: ["이대로면 1회독 끝이 밀려. 오늘 0개면 더 밀린다"],
    wild: ["1회독도 못 끝내고 시험 볼 거야? 하앗?! 오늘 돌 {N}개 해"],
  },
  remain: {
    mild: ["오늘 돌 {N}개 남았어요. 지금 시작하면 금방이에요"],
    spicy: ["{N}개 남았다. 지금 안 하면 오늘 0개로 끝남"],
    wild: ["저녁인데 아직 0개? 오늘 공부 포기한 거지? ㅋ"],
  },
  dday: {
    mild: ["D-{D}! 오늘 돌 {N}개만 하면 계획대로예요"],
    spicy: ["D-{D}인데 오늘 아직 0개"],
    wild: ["D-{D}. 오늘 0개인데 잠이 와? 우라아아!!"],
  },
  last: {
    mild: ["자기 전 15분만! 돌 하나면 돼요"],
    spicy: ["오늘 끝나기 전에 돌 하나. 15분. 변명 없음"],
    wild: ["15분도 못 하는 애가 1등급? 하앗?!"],
  },
};

const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(N|M|D|친구)\}/g, (_, k: string) => String(v[k] ?? ""));

/** 같은 날 같은 종류는 같은 문구 (날짜로 고름) — 매번 바뀌면 산만하고, 테스트도 쉬움 */
function pick(list: string[], day: string): string {
  const n = [...day].reduce((a, c) => a + c.charCodeAt(0), 0);
  return list[n % list.length];
}

const TITLE: Record<NotifyLevel, string> = { mild: "경성을 명문고로", spicy: "경성을 명문고로 🔥", wild: "경성을 명문고로 🔥🔥" };

/**
 * 지금 보낼 알림 하나 (없으면 null).
 * 시간표(한국 시각): 07:30 어제 0분이면 아침 한마디 · 수업 끝 + 30분 오늘 시작 · 19시 대결/분량 밀림 · 20:30 남은 돌 · 21:30 D-day · 22:30 마지막 한마디.
 * 그날 공부를 시작했으면(기록이 하나라도 있으면) 아침 말고는 아무것도 안 보낸다.
 */
export function chooseNotice(x: NotifyInput): Notice | null {
  const { prefs } = x;
  if (!prefs.on) return null;
  if (x.sentKinds.length >= MAX_PER_DAY) return null;
  if (quietNow(x.now, prefs)) return null;
  if (x.lastSentAt && x.now.getTime() - x.lastSentAt.getTime() < MIN_GAP_MIN * 60_000) return null;

  const { min, weekday } = kstClock(x.now);
  const today = studyDay(x.now);
  const st = x.state && x.state.day === today ? x.state : null;
  const left = st ? Math.max(0, st.total - st.done) : 0;
  if (st && st.total > 0 && left === 0) return null; // 오늘 할 일 다 끝냄
  if (st?.rest) return null; // 휴식권 쓴 날
  const N = left || (x.state?.total ?? 0) || 1;
  const D = x.state?.exam ? daysBetween(today, x.state.exam) : null;
  const sent = new Set(x.sentKinds);
  const school = weekday >= 1 && weekday <= 5;
  const afterClass = (school ? toMin(prefs.classTo) : 13 * 60) + 30;

  const slots: { kind: keyof typeof COPY; at: number; ok: boolean }[] = [
    { kind: "morning", at: 7 * 60 + 30, ok: !x.studiedYesterday && !x.studiedToday && min < 9 * 60 },
    { kind: "start", at: afterClass, ok: !x.studiedToday },
    { kind: "rival", at: 19 * 60, ok: !x.studiedToday && !!x.rival && x.rival.gap > 0 },
    { kind: "behind", at: 19 * 60, ok: !x.studiedToday && !!x.state?.behind },
    { kind: "remain", at: 20 * 60 + 30, ok: !x.studiedToday },
    { kind: "dday", at: 21 * 60 + 30, ok: !x.studiedToday && D !== null && D >= 0 && D <= 30 },
    { kind: "last", at: 22 * 60 + 30, ok: !x.studiedToday },
  ];
  // 시간이 된 것 중 아직 안 보낸 가장 늦은 것 하나 (밀린 건 건너뜀: 늦게 켜도 폭탄 X)
  const due = slots.filter((s) => s.ok && !sent.has(s.kind) && min >= s.at).at(-1);
  if (!due) return null;
  const level = prefs.level;
  const body = fill(pick(COPY[due.kind][level], today), { N, M: x.rival?.gap ?? 0, D: D ?? 0, 친구: x.rival?.name ?? "친구" });
  // 밤 마지막 한마디는 '5분만 하기 / 휴식권' 화면으로 (휴식권 B)
  return { kind: due.kind, title: TITLE[level], body, url: due.kind === "last" ? "/rest" : "/" };
}

/** 설정의 '시험 알림 보내기' */
/** 친구가 찔렀을 때 (받는 사람의 맛 단계로). 이름은 30자까지만. */
export function pokeNotice(level: NotifyLevel, from: string): Notice {
  const name = from.trim().slice(0, 30) || "친구";
  const body = {
    mild: `${name}이(가) 콕 찔렀어요. 같이 시작해 볼까요?`,
    spicy: `${name}한테 찔림 👉 오늘 0분인 거 들켰다`,
    wild: `${name}이(가) 너 찔렀음 👉 친구한테까지 걱정 듣는 중 ㅋ`,
  }[level];
  return { kind: "poke", title: TITLE[level], body, url: "/friends" };
}

export function testNotice(level: NotifyLevel): Notice {
  const body = { mild: "알림이 잘 와요! 이렇게 알려 줄게요", spicy: "알림 연결 끝. 이제 도망 못 감", wild: "알림 연결 완료 ㅋ 이제 매일 찾아간다" }[level];
  return { kind: "test", title: TITLE[level], body, url: "/settings" };
}
