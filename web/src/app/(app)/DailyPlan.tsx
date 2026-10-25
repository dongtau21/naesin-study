"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { PushLink } from "@/components/PushLink";
import type { PackSubject } from "@/lib/packs";
import {
  addDays,
  firstRound,
  bandSegments,
  DEFAULT_PLAN,
  forecast,
  lastEnd,
  markerPct,
  MIN_PER_STONE,
  minutesText,
  needPerDay,
  OPEN_PLAN,
  PER_SUBJECT_MAX,
  perDayOf,
  pickToday,
  queues,
  shortDate,
  spacedDue,
  subjectEnd,
  todayStats,
  type PlanPrefs,
  type PlanStone,
} from "@/lib/plan";
import { packKey, readProgress } from "@/lib/packSteps";
import { reportToday, showBadge } from "@/lib/pushClient";
import type { PackSummary } from "@/lib/server/packs";
import type { ProjectSummary } from "@/lib/server/projects";
import { SUBJECTS, studyDate } from "@/lib/setup";
import { cyclePacks } from "@/lib/cycle";
import { roundPacks } from "@/lib/rounds";
import { Essence } from "./study/[id]/Essence";
import styles from "./plan.module.css";
import home from "./homePath.module.css";
import { useRouter } from "next/navigation";
import { pullProgress } from "@/lib/progressSync";
import { Party } from "@/components/Party";
import { RestDayCard, RestRow, useRestState } from "@/components/RestTicket";
import { getWear } from "@/lib/wear";

export { OPEN_PLAN };

const DAY_KEY = "plan-day";
type Day = { date: string; sig: string; keys: string[]; extra: string[] };
type Queues = ReturnType<typeof queues>;
const sigOf = (p: PlanPrefs) => JSON.stringify([p.per, p.defer ?? []]);
const keyOf = (s: { packId: string; k: number }) => `${s.packId}#${s.k}`;
const color = (s: string) => SUBJECTS.find((x) => x.id === s)?.color ?? "#777";
const subjectName = (s: string) => SUBJECTS.find((x) => x.id === s)?.name ?? s;
/** 과목 글자색 (밝은 과목색 위 글씨는 읽기 힘들어서 진하게) */
const INK: Record<string, string> = {
  english: "#c46a00",
  korean_history: "#8a4ad6",
  social: "#1f8a80",
  science: "#9a7b00",
};
const ink = (s: string) => INK[s] ?? "#4b4b4b";
/** 한국사가 / 과학이 */
const ga = (w: string) => {
  const c = w.charCodeAt(w.length - 1) - 0xac00;
  return w + (c >= 0 && c <= 11171 && c % 28 ? "이" : "가");
};
const PHASE_COLOR: Record<string, string> = {
  "1회독": "#1cb0f6",
  "2회독": "#58cc02",
  "3회독": "#ce82ff",
  "실전 모의": "#ff9600",
  "직전 1주": "#ff4b4b",
};
const CHECK = <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />;

function readDay(): Day | null {
  try {
    return JSON.parse(localStorage.getItem(DAY_KEY) ?? "null") as Day | null;
  } catch {
    return null;
  }
}
function writeDay(d: Day) {
  try {
    localStorage.setItem(DAY_KEY, JSON.stringify(d));
  } catch {}
}
/** 끝낸 날 기록 (기억 지키기용) — 기기에 있는 진도에서 */
function doneAtMap(packs: PackSummary[]) {
  const out: Record<string, Record<string, string>> = {};
  for (const p of packs) {
    try {
      const raw = JSON.parse(localStorage.getItem(packKey(p.id)) ?? "null") as {
        doneAt?: Record<string, string>;
      } | null;
      if (raw?.doneAt) out[p.id] = raw.doneAt;
    } catch {}
  }
  return out;
}

/** 그날의 목록: 처음 본 순간 정해서 기기에 고정 (설정이 바뀌면 다시). 홈 줄과 오늘 할 일 화면이 같이 쓴다. */
function ensureDay(q: Queues, plan: PlanPrefs): Day {
  const d = studyDate(new Date());
  const saved = readDay();
  if (saved && saved.date === d && saved.sig === sigOf(plan)) return saved;
  const fresh = {
    date: d,
    sig: sigOf(plan),
    keys: pickToday(q, plan).map(keyOf),
    extra: [],
  };
  writeDay(fresh);
  return fresh;
}

/** 과목마다 1회독 끝 날짜 + 전체(제일 늦은 과목). 쉬는 과목이 있으면 last = null, active = 쉬는 과목 빼고 제일 늦은 날. */
function planEnds(q: Queues, per: PlanPrefs["per"], today: string) {
  const ends: Partial<Record<PackSubject, string | null>> = {};
  for (const s of Object.keys(q) as PackSubject[]) ends[s] = subjectEnd(q[s]?.length ?? 0, per[s] ?? 0, today);
  const list = Object.values(ends);
  return {
    ends,
    last: lastEnd(list, today),
    active: lastEnd(
      list.filter((e): e is string => e !== null),
      today,
    ),
  };
}

/** 1회독 팩 + 2·3회독 돌 (앞 팩을 끝내야 열림) + 범위 끝 뒤 복습 사이클 돌 (그 과목 회독까지 다 끝내야 열림) */
export const withRounds = (packs: PackSummary[]): PackSummary[] => {
  const rounds = [...packs, ...roundPacks(packs)];
  return [...rounds, ...cyclePacks(rounds)];
};
const remainingOf = (q: Queues) => Object.values(q).reduce((n, l) => n + (l?.length ?? 0), 0);

function useSheetEvent(open: () => void) {
  useEffect(() => {
    window.addEventListener(OPEN_PLAN, open);
    return () => window.removeEventListener(OPEN_PLAN, open);
  }, [open]);
}

/**
 * 오늘 할 일 (시안 A): 큰 % 원 → 기억 지키기 → 오늘 할 돌 체크 목록 → ⭐ 보너스 → 다 끝내면 열리는 두 버튼.
 * 다 끝내면: 100% 카드 → 오늘 꺼 복습·액기스 → 내일 꺼 미리 → ✨ AI 액기스.
 */
export function TodayPlan({
  packs,
  isDone,
  ready,
  projects,
  plan,
  examDate,
}: {
  packs: PackSummary[];
  isDone: (packId: string, k: number) => boolean;
  ready: boolean;
  projects: ProjectSummary[];
  plan: PlanPrefs | null;
  examDate: string | null;
}) {
  const [today, setToday] = useState<string | null>(null);
  const [day, setDay] = useState<Day | null>(null);
  const [sheet, setSheet] = useState(false);
  const [saved, setSaved] = useState<PlanPrefs | null>(null);
  const [spaced, setSpaced] = useState<"none" | "due" | "done">("none");
  const [stats, setStats] = useState<{
    minutes: number;
    answers: number;
    correct: number;
  } | null>(null);
  const [unfold, setUnfold] = useState(false);
  const [restState, setRest] = useRestState();
  // 분량 시트는 과목별 개수만 보냄 → 미룬 돌 설정은 그대로 둔다
  const active = saved ? { ...saved, defer: saved.defer ?? plan?.defer } : plan;
  const openSheet = useMemo(() => () => setSheet(true), []);
  useSheetEvent(openSheet);

  const all = useMemo(() => withRounds(packs), [packs]);
  const q = useMemo(() => queues(all, isDone, active?.defer), [all, isDone, active?.defer]);
  const q1 = useMemo(() => firstRound(q), [q]);
  const remaining = remainingOf(q1);
  const total = packs.reduce((n, p) => n + p.stages.length, 0);

  useEffect(() => {
    if (!ready || !active) return;
    const t = setTimeout(() => {
      const d = studyDate(new Date());
      setToday(d);
      setDay(ensureDay(q, active));
      const map = doneAtMap(packs);
      const due = spacedDue(map, d).length > 0 || Object.keys(map).length > 0;
      setSpaced(!due ? "none" : readProgress(`r-spaced-${d}`)?.done ? "done" : "due");
    }, 0);
    return () => clearTimeout(t);
    // q changes as stones get done; the list for the day stays fixed on purpose
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, active, packs]);

  const byKey = useMemo(() => {
    const m = new Map<string, PlanStone>();
    for (const p of all)
      p.stages.forEach((s, k) =>
        m.set(`${p.id}#${k}`, {
          packId: p.id,
          title: p.title,
          subject: p.subject,
          k,
          name: s.name,
          key: s.key,
        }),
      );
    return m;
  }, [all]);

  const keys = day?.keys ?? [];
  const st = todayStats(keys, isDone);
  const allDone = st.total > 0 && st.done === st.total;

  useEffect(() => {
    if (!allDone) return;
    let live = true;
    fetch("/api/timer")
      .then((r) => r.json())
      .then((r: { ok?: boolean; minutes?: Record<string, number>; answers?: number; correct?: number }) => {
        if (live && r?.ok)
          setStats({
            minutes: Object.values(r.minutes ?? {}).reduce((a, b) => a + b, 0),
            answers: r.answers ?? 0,
            correct: r.correct ?? 0,
          });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [allDone]);

  // 알림 문구용: 오늘 몇 돌 남았는지·1회독이 밀리는지 서버에 알려 둠 (바뀔 때만)
  useEffect(() => {
    if (!today || !active || !day) return;
    const e = planEnds(q1, active.per, today);
    const behind = !!examDate && !!e.active && e.active > addDays(examDate, -14);
    reportToday({ day: today, done: st.done, total: st.total, behind, exam: examDate, ...(restState?.today ? { rest: true } : {}) });
    showBadge(restState?.today ? 0 : st.total - st.done);
  }, [today, active, day, q1, examDate, st.done, st.total, restState?.today]);

  const sheetEl = sheet && <PlanSheet plan={active} packs={packs} q={q1} total={total} examDate={examDate} onClose={() => setSheet(false)} onSaved={(p) => (setSaved(p), setSheet(false))} />;

  if (!active)
    return (
      <>
        <button type="button" className={styles.start} onClick={() => setSheet(true)}>
          <b>매일 커리큘럼 시작하기</b>
          <span>과목마다 하루 몇 돌씩 할지만 정하면, 오늘 할 돌·1회독 끝나는 날·회독 계획까지 바로 계산돼요.</span>
          <em>하루 분량 정하기 ›</em>
        </button>
        {sheetEl}
      </>
    );

  const stones = keys.map((k) => byKey.get(k)).filter((s): s is PlanStone => !!s);
  const extra = (day?.extra ?? []).map((k) => byKey.get(k)).filter((s): s is PlanStone => !!s);
  const bonus = projects.filter((p) => p.created === today && !readProgress(p.id)?.done);
  const ends = today ? planEnds(q1, active.per, today) : null;
  const f = today ? forecast(remaining, total, Math.max(1, perDayOf(active)), today, examDate, ends?.active ?? undefined) : null;
  const nextKey = [...stones, ...extra].find((s) => !isDone(s.packId, s.k));
  const taken = new Set([...keys, ...(day?.extra ?? [])]);
  const rest: Queues = {};
  for (const [s, list] of Object.entries(q)) rest[s as PackSubject] = list!.filter((x) => !taken.has(keyOf(x)));
  const tomorrow = pickToday(rest, active);
  const extraLeft = extra.some((s) => !isDone(s.packId, s.k));

  function moreForTomorrow() {
    if (!day || !tomorrow.length) return;
    const next = { ...day, extra: [...day.extra, ...tomorrow.map(keyOf)] };
    writeDay(next);
    setDay(next);
  }

  // 과목 칸이 사이클 돌로 넘어간 과목들 (범위 · 회독 다 끝냄)
  const cycling = (Object.keys(q) as PackSubject[])
    .filter((s) => q[s]?.[0]?.cycle)
    .map(subjectName)
    .join(" · ");
  const forecastLine = f && (
    <span className={styles.fc} data-late={f.late || undefined}>
      {cycling ? `범위 끝! 복습 사이클 도는 중 (${cycling})` : remaining === 0 ? "1회독 끝! 이제 회독·실전 단계예요" : ends?.last === null ? "쉬는 과목이 있어서 1회독이 안 끝나요" : `1회독 끝 ${shortDate(f.r1End)} 예상`}
      {f.daysLeft !== null ? ` · 시험 D-${f.daysLeft}` : ""}
      {f.late ? ` · 시험 2주 전보다 늦어요 → 맞추려면 하루 ${f.need}돌(약 ${minutesText((f.need ?? 0) * MIN_PER_STONE)})` : f.tight ? " · 조금 빠듯해요" : ""}
    </span>
  );

  const row = (s: PlanStone, kind: "quota" | "extra") => {
    const done = isDone(s.packId, s.k);
    const isNext = !done && nextKey && keyOf(nextKey) === keyOf(s);
    const href = `/study/${s.packId}?stage=${s.k}`;
    return (
      <li
        key={keyOf(s)}
        className={styles.item}
        data-done={done || undefined}
        data-next={isNext || undefined}
        data-extra={kind === "extra" || undefined}
        style={{ "--c": color(s.subject), "--tone": ink(s.subject) } as CSSProperties}
      >
        <PushLink href={href} className={styles.itemLink}>
          <span className={styles.dot} aria-hidden="true">
            {done && <svg viewBox="0 0 24 24">{CHECK}</svg>}
          </span>
          <span className={styles.itemText}>
            <b>
              {subjectName(s.subject)} · {s.name}
            </b>
            <small>{isNext ? `다음 차례 · 약 ${MIN_PER_STONE}분` : kind === "extra" ? `내일 꺼 미리 · ${s.title}` : s.title}</small>
          </span>
          {isNext && <span className={styles.go}>지금 하기</span>}
        </PushLink>
      </li>
    );
  };

  const spacedCard = spaced !== "none" && today && (
    <PushLink href={`/study/r-spaced-${today}`} className={styles.spaced} data-done={spaced === "done" || undefined}>
      <span className={styles.spacedIcon} aria-hidden="true">
        <svg viewBox="0 0 24 24">
          {spaced === "done" ? CHECK : <path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5" fill="none" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />}
        </svg>
      </span>
      <span className={styles.itemText}>
        <b>{spaced === "done" ? "기억 지키기 끝" : "먼저 5분 · 기억 지키기"}</b>
        <small>1·3·7·14일 전에 배운 개념을 다시 가려요</small>
      </span>
      <span className={styles.spacedGo}>{spaced === "done" ? "다시" : "시작"}</span>
    </PushLink>
  );

  const bonusRows = bonus.map((p) => (
    <li key={p.id} className={styles.item} data-bonus>
      <PushLink href={`/study/${p.id}`} className={styles.itemLink}>
        <svg className={styles.star} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" fill="#ffc800" />
        </svg>
        <span className={styles.itemText}>
          <b>보너스 · {p.title}</b>
          <small>AI가 오늘 넣어 줌 · 할당량엔 안 들어가요</small>
        </span>
      </PushLink>
    </li>
  ));

  if (allDone && today) {
    const acc = stats && stats.answers ? Math.round((stats.correct / stats.answers) * 100) : null;
    const minutes = stats?.minutes ? (stats.minutes >= 60 ? `${Math.floor(stats.minutes / 60)}시간${stats.minutes % 60 ? ` ${stats.minutes % 60}분` : ""}` : `${stats.minutes}분`) : null;
    return (
      <section className={styles.todo} aria-label="오늘 할 일">
        <Party kind={getWear().party} />
        <div className={styles.summary} data-full>
          <svg className={styles.ring} viewBox="0 0 84 84" aria-hidden="true">
            <circle cx="42" cy="42" r="34" fill="none" stroke="#58cc02" strokeWidth="10" />
            <path d="M28 43l9 9 19-20" fill="none" stroke="#58cc02" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div className={styles.summaryText}>
            <b>오늘 할당량 100%!</b>
            <span className={styles.fullLine}>{[`${st.total}돌`, minutes, acc !== null ? `정답률 ${acc}%` : null].filter(Boolean).join(" · ")}</span>
            {forecastLine}
          </div>
        </div>

        <button type="button" className={styles.fold} onClick={() => setUnfold((u) => !u)} aria-expanded={unfold}>
          <span className={styles.dot} style={{ "--c": "#ce82ff" } as CSSProperties} aria-hidden="true">
            <svg viewBox="0 0 24 24">{CHECK}</svg>
          </span>
          <span>{spaced !== "none" ? `기억 지키기 · 오늘 한 돌 ${st.total}개 모두 끝` : `오늘 한 돌 ${st.total}개 모두 끝`}</span>
          <em>{unfold ? "접기" : "펼치기"}</em>
        </button>
        {unfold && (
          <>
            {spacedCard}
            <ol className={styles.items}>{stones.map((s) => row(s, "quota"))}</ol>
          </>
        )}

        <b className={styles.label}>이제 뭐 할까요?</b>
        <PushLink href={`/study/r-today-${today}`} className={styles.review}>
          <b>오늘 꺼 복습 · 액기스 (5분)</b>
          <span>오늘 배운 핵심 문장 다시 가리기 + 오늘 틀린 문제 + AI 액기스 정리</span>
        </PushLink>
        {extra.length > 0 && <ol className={styles.items}>{extra.map((s) => row(s, "extra"))}</ol>}
        {!extraLeft &&
          (tomorrow.length ? (
            <button type="button" className={styles.ahead} onClick={moreForTomorrow}>
              <b>내일 꺼 미리 하기</b>
              <span>
                다음: {subjectName(tomorrow[0].subject)} {tomorrow[0].name}
                {tomorrow.length > 1 ? ` 외 ${tomorrow.length - 1}돌` : ""} · 미리 하면 1회독이 당겨져요
              </span>
            </button>
          ) : (
            <p className={styles.hintLine}>1회독 돌을 전부 끝냈어요! 이제 회독·실전 단계예요.</p>
          ))}
        {bonusRows.length > 0 && <ol className={styles.items}>{bonusRows}</ol>}

        <Essence
          id={`r-today-${today}`}
          look={{
            button: styles.essenceButton,
            card: styles.essence,
            title: styles.essenceTitle,
            list: styles.essenceList,
          }}
        />
        {sheetEl}
      </section>
    );
  }

  const R = 38;
  const C = 2 * Math.PI * R;
  return (
    <section className={styles.todo} aria-label="오늘 할 일">
      <div className={styles.summary}>
        <div className={styles.ringBox}>
          <svg className={styles.ring} viewBox="0 0 92 92" aria-hidden="true">
            <circle cx="46" cy="46" r={R} fill="none" stroke="#e5e5e5" strokeWidth="10" />
            {st.done > 0 && (
              <circle cx="46" cy="46" r={R} fill="none" stroke="#58cc02" strokeWidth="10" strokeDasharray={`${(st.pct / 100) * C} ${C}`} strokeLinecap="round" transform="rotate(-90 46 46)" />
            )}
          </svg>
          <b aria-label={`오늘 할당량 ${st.pct}%`}>{st.pct}%</b>
        </div>
        <div className={styles.summaryText}>
          <b>{day ? `${st.total}돌 중 ${st.done}돌 끝` : "오늘 할 돌 고르는 중…"}</b>
          {day && st.total > st.done && <span>{minutesText(st.total - st.done)} 남았어요</span>}
          {forecastLine}
        </div>
      </div>

      <RestDayCard state={restState} onChange={setRest} />
      {spacedCard}

      <b className={styles.label}>오늘 할 돌</b>
      <ol className={styles.items}>
        {stones.map((s) => row(s, "quota"))}
        {extra.map((s) => row(s, "extra"))}
        {bonusRows}
        {day && stones.length === 0 && <li className={styles.empty}>오늘 할 돌이 없어요. 범위의 돌을 다 끝냈어요!</li>}
      </ol>

      {stones.length > 0 && (
        <div className={styles.locked}>
          <b>
            다 끝내면 열려요 ({st.done}/{st.total})
          </b>
          <div>
            <span>내일 꺼 미리 하기</span>
            <span>오늘 꺼 복습 · 액기스</span>
          </div>
        </div>
      )}

      {stones.length > 0 && st.done < st.total && <RestRow state={restState} left={st.total - st.done} streak={null} onChange={setRest} />}

      <PushLink href={"/teacher?q=" + encodeURIComponent("오늘은 ")} className={styles.ask}>
        AI 탭에 &ldquo;오늘은 적게&rdquo;, &ldquo;한국사 위주로&rdquo;라고 해도 바뀌어요
      </PushLink>
      {sheetEl}
    </section>
  );
}

const STEPS = (remaining: number, days: number | null) => [
  `남은 돌 ${remaining}개 세는 중`,
  days !== null ? `시험까지 ${days}일에 나누는 중` : "하루 분량으로 나누는 중",
  "과목마다 하루 분량 맞추는 중",
  "1·2·3회독 자리 잡는 중",
  "기억 지키기(1·3·7·14일) 넣는 중",
  "완성!",
];

/**
 * 분량 정하기 (시안 B): 위 "시험까지 계획" 띠(단계 색 + 과목마다 1회독 끝 표시), 과목마다 막대기 한 줄(0~8돌), 합계.
 * 쌤 기준(시험 14일 전)보다 늦는 과목이 있으면 띠의 늦는 부분이 빨갛고, 한 줄 경고 + 맞추기 버튼 하나.
 */
export function PlanSheet({
  plan,
  packs,
  q,
  total,
  examDate,
  onClose,
  onSaved,
  today: fixedToday,
}: {
  plan: PlanPrefs | null;
  packs: PackSummary[];
  q: Queues;
  total: number;
  examDate: string | null;
  onClose: () => void;
  onSaved: (p: PlanPrefs) => void;
  today?: string;
}) {
  const withPacks = SUBJECTS.filter((s) => packs.some((p) => p.subject === s.id));
  const without = SUBJECTS.filter((s) => !packs.some((p) => p.subject === s.id));
  const [per, setPer] = useState<PlanPrefs["per"]>(() => {
    const base = plan?.per ?? DEFAULT_PLAN.per;
    return Object.fromEntries(withPacks.map((s) => [s.id, base[s.id as PackSubject] ?? 2]));
  });
  const [step, setStep] = useState(-1);
  const [failed, setFailed] = useState(false);
  const today = useMemo(() => fixedToday ?? studyDate(new Date()), [fixedToday]);
  const remaining = remainingOf(q);
  const sum = perDayOf({ per });
  const left = (s: string) => q[s as PackSubject]?.length ?? 0;
  const { ends, last, active } = planEnds(q, per, today);
  const f = forecast(remaining, total, Math.max(1, sum), today, examDate, active ?? undefined);
  const deadline = examDate ? addDays(examDate, -14) : null;
  // 가장 늦게 끝나는 과목이 쌤 기준보다 늦으면 경고 (쉬는 과목은 일부러 쉬는 거라 경고 안 함)
  const worst = withPacks
    .map((s) => ({ id: s.id as PackSubject, name: s.name as string, end: ends[s.id as PackSubject] ?? null }))
    .filter((x): x is { id: PackSubject; name: string; end: string } => !!x.end && left(x.id) > 0)
    .sort((a, b) => (a.end < b.end ? 1 : -1))[0];
  const late = !!deadline && !!worst && worst.end > deadline;
  const fix = late && examDate ? Math.min(PER_SUBJECT_MAX, needPerDay(left(worst.id), today, examDate)) : 0;
  const fixEnd = late ? subjectEnd(left(worst.id), fix, today) : null;

  function set(id: string, n: number) {
    setPer((p) => ({ ...p, [id]: Math.max(0, Math.min(PER_SUBJECT_MAX, n)) }));
  }

  async function save() {
    setFailed(false);
    const steps = STEPS(remaining, f.daysLeft);
    for (let i = 0; i < steps.length; i++) {
      setStep(i);
      await new Promise((r) => setTimeout(r, i === steps.length - 1 ? 700 : 420));
    }
    const next = { per };
    const r = (await (
      await fetch("/api/plan", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(next),
      })
    )
      .json()
      .catch(() => null)) as { ok?: boolean } | null;
    if (!r?.ok) {
      setStep(-1);
      return setFailed(true);
    }
    try {
      localStorage.removeItem(DAY_KEY);
    } catch {}
    onSaved(next);
  }

  // 띠 위 과목 표시: 가까우면 두 줄로 엇갈리게
  const markers = examDate
    ? withPacks
        .filter((s) => left(s.id) > 0 && ends[s.id as PackSubject])
        .map((s) => ({
          id: s.id,
          name: s.name,
          end: ends[s.id as PackSubject]!,
          pct: markerPct(ends[s.id as PackSubject]!, today, examDate),
        }))
        .sort((a, b) => a.pct - b.pct)
    : [];
  const placed = markers.reduce<((typeof markers)[number] & { lane: number })[]>((out, m) => {
    const before = out[out.length - 1];
    return [...out, { ...m, lane: before && m.pct - before.pct < 22 ? 1 - before.lane : 0 }];
  }, []);
  const twoLanes = placed.some((m) => m.lane === 1);
  const segs = bandSegments(f.phases, today, examDate);
  const deadlinePct = examDate && deadline ? markerPct(addDays(deadline, -1), today, examDate) : 0;

  const sheet = (
    <div className={styles.backdrop} role="dialog" aria-modal="true" aria-label="하루 분량 정하기" onClick={(e) => e.target === e.currentTarget && step < 0 && onClose()}>
      <div className={styles.sheet}>
        {step >= 0 ? (
          <div className={styles.computing} aria-live="polite">
            <span className={styles.spinner} aria-hidden="true" />
            <b>
              AI가 앞으로의 학습 계획
              <br />
              계산하는 중..!
            </b>
            <ul>
              {STEPS(remaining, f.daysLeft).map((s, i) => (
                <li key={s} data-on={i === step || undefined} data-done={i < step || undefined}>
                  {i < step ? "✓ " : ""}
                  {s}
                  {i === step && i < 5 ? "…" : ""}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <>
            <header className={styles.sheetHead}>
              <b>하루 분량</b>
              <button type="button" onClick={onClose} aria-label="닫기">
                ✕
              </button>
            </header>

            {examDate && (
              <div className={styles.band}>
                <b>시험까지 계획</b>
                {placed.length > 0 && (
                  <div className={styles.markers} data-two={twoLanes || undefined}>
                    {placed.map((m) => (
                      <span
                        key={m.id}
                        style={{
                          left: `${m.pct}%`,
                          transform: `translateX(-${m.pct}%)`,
                          color: late && worst?.id === m.id ? "#d33b25" : ink(m.id),
                          top: m.lane ? 16 : 0,
                        }}
                      >
                        {m.name} {shortDate(m.end)}
                      </span>
                    ))}
                  </div>
                )}
                <div className={styles.bar} aria-hidden="true">
                  {late ? (
                    <>
                      <span
                        style={{
                          width: `${deadlinePct}%`,
                          background: PHASE_COLOR["1회독"],
                        }}
                      />
                      <span style={{ flex: 1, background: "#ff4b4b" }} />
                    </>
                  ) : (
                    segs.map((s) => (
                      <span
                        key={s.name}
                        style={{
                          width: `${s.pct}%`,
                          background: PHASE_COLOR[s.name],
                        }}
                      />
                    ))
                  )}
                </div>
                <div className={styles.dates}>
                  <span>오늘 {shortDate(today)}</span>
                  {late ? (
                    <span className={styles.deadline} style={{ left: `${deadlinePct}%`, transform: `translateX(-${deadlinePct}%)` }}>
                      쌤 기준 {shortDate(deadline!)}
                    </span>
                  ) : (
                    remaining > 0 && <span>1회독 끝 {shortDate(f.r1End)}</span>
                  )}
                  <span>시험 {shortDate(examDate)}</span>
                </div>
                {!late && (
                  <div className={styles.legend}>
                    {f.phases.map((p) => (
                      <span key={p.name}>
                        <i style={{ background: PHASE_COLOR[p.name] }} aria-hidden="true" />
                        {p.name}
                        {p.name === "1회독" ? "" : ` ${shortDate(p.from)}~${p.from.slice(5, 7) === p.to.slice(5, 7) ? Number(p.to.slice(8, 10)) : shortDate(p.to)}`}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {late && worst && (
              <div className={styles.warn} role="status">
                <div>
                  <b>
                    {ga(worst.name)} 늦어요 ({examDate && worst.end > examDate ? "시험 뒤 " : ""}{shortDate(worst.end)} 끝)
                  </b>
                  <span>{fix > (per[worst.id] ?? 0) ? `하루 ${fix}돌이면 ${shortDate(fixEnd!)}에 끝나요` : `하루 ${PER_SUBJECT_MAX}돌이어도 쌤 기준보다 늦어요`}</span>
                </div>
                {fix > (per[worst.id] ?? 0) && (
                  <button type="button" onClick={() => set(worst.id, fix)}>
                    {fix}돌로 맞추기
                  </button>
                )}
              </div>
            )}

            <div className={styles.rows}>
              {withPacks.map((s) => {
                const n = per[s.id as PackSubject] ?? 0;
                const isLate = late && worst?.id === s.id;
                const status = left(s.id) === 0 ? "1회독 끝!" : n === 0 ? "쉬는 중" : !examDate ? `1회독 끝 ${shortDate(ends[s.id as PackSubject]!)}` : null;
                return (
                  <div
                    key={s.id}
                    className={styles.row}
                    style={
                      {
                        "--c": s.color,
                        "--tone": isLate ? "#d33b25" : ink(s.id),
                        "--p": `${(n / PER_SUBJECT_MAX) * 100}%`,
                      } as CSSProperties
                    }
                  >
                    <div className={styles.rowName} data-late={isLate || undefined}>
                      <b>{s.name}</b>
                      {status && <small>{status}</small>}
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={PER_SUBJECT_MAX}
                      step={1}
                      value={n}
                      aria-label={`${s.name} 하루 돌 수`}
                      aria-valuetext={`${n}돌`}
                      onChange={(e) => set(s.id, Number(e.target.value))}
                      className={styles.range}
                    />
                    <b className={styles.rowN}>{n}돌</b>
                  </div>
                );
              })}
              {without.map((s) => (
                <div key={s.id} className={styles.row} data-off>
                  <div className={styles.rowName}>
                    <b>{s.name}</b>
                  </div>
                  <span className={styles.soon}>준비 중 · 팩이 생기면 열려요</span>
                </div>
              ))}
            </div>
            <p className={styles.hint}>돌 하나 = 개념 몇 쪽 또는 문제 한 묶음(약 {MIN_PER_STONE}분) · 매일 기억 지키기 5분은 따로</p>

            <div className={styles.total} data-late={late || last === null || undefined}>
              <b>
                하루 총 {sum}돌 · {minutesText(sum)}
              </b>
              <span>
                {remaining === 0
                  ? "1회독 끝! 이제 회독·실전 단계예요"
                  : last === null
                    ? "쉬는 과목이 있어서 1회독이 안 끝나요"
                    : `전체 1회독 끝 ${shortDate(last)}${late ? " · 2·3회독 자리가 없어요" : f.daysLeft !== null ? ` · 시험 ${Math.round((Date.parse(examDate!) - Date.parse(last)) / 86_400_000)}일 전` : ""}`}
              </span>
            </div>

            {failed && <p className={styles.failed}>저장하지 못했어요. 다시 눌러 주세요.</p>}
            <button type="button" className={styles.save} onClick={save} disabled={sum === 0}>
              이대로 할게요
            </button>
          </>
        )}
      </div>
    </div>
  );
  // 홈 위 상자(흐림 효과)가 fixed 위치를 가두지 않게 문서 맨 위에 그린다
  return typeof document === "undefined" ? sheet : createPortal(sheet, document.body);
}

/** 내 돌다리 (AI 어시스턴트가 만든 벼락치기·문제 모음) + AI에게 부탁하는 입구. 진도는 기기·서버에서. */
export function MyPaths({ projects, examDays }: { projects: ProjectSummary[]; examDays: number | null }) {
  const router = useRouter();
  const [pct, setPct] = useState<Record<string, number>>({});
  const [asking, setAsking] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    const read = () => {
      const out: Record<string, number> = {};
      for (const p of projects) {
        const s = readProgress(p.id);
        out[p.id] = s?.done ? 100 : Math.round(((s?.max ?? 0) / Math.max(1, p.steps - 1)) * 100);
      }
      if (live) setPct(out);
    };
    const t = setTimeout(read, 0);
    if (projects.length) pullProgress(projects.map((p) => p.id)).then(read);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [projects]);

  async function remove(id: string) {
    if (asking !== id) return setAsking(id);
    setAsking(null);
    await fetch(`/api/projects?id=${id}`, { method: "DELETE" }).catch(() => {});
    router.refresh();
  }

  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className={home.mine}>
      <b className={styles.label}>내 돌다리</b>
      {examDays !== null && examDays >= 0 && examDays <= 7 && !projects.some((p) => p.title.includes("모의고사")) && (
        <PushLink href={"/teacher?q=" + encodeURIComponent("시험 직전 모의고사 만들어 줘")} className={home.mineExam}>
          <b>🔥 시험 D-{examDays} · 직전 모드</b>
          <span>못 고친 오답 먼저 + 범위 전체에서 고르게 40문제로 모의고사 만들기</span>
        </PushLink>
      )}
      {projects.map((p) => {
        const left = p.deadline ? Math.ceil((Date.parse(p.deadline) - Date.parse(today)) / 86_400_000) : null;
        return (
          <div key={p.id} className={home.mineCard} data-kind={p.kind}>
            <PushLink href={`/study/${p.id}`} className={home.mineMain}>
              <span className={home.mineTag}>
                {p.kind === "cram" ? "벼락치기" : "문제 모음"}
                {left !== null ? ` · ${left < 0 ? "마감 지남" : left === 0 ? "오늘 마감" : `D-${left}`}` : ""}
              </span>
              <b>{p.title}</b>
              <span className={home.mineBar} aria-label={`${pct[p.id] ?? 0}% 했어요`}>
                <i style={{ width: `${pct[p.id] ?? 0}%` }} />
              </span>
            </PushLink>
            <button type="button" className={home.mineX} onClick={() => remove(p.id)} onBlur={() => setAsking(null)} aria-label={`${p.title} 지우기`}>
              {asking === p.id ? "지울까요?" : "✕"}
            </button>
          </div>
        );
      })}
      <PushLink href="/teacher" className={home.mineAsk}>
        AI에게 부탁하기 <small>벼락치기 · 어려운 문제 · 사진 넣기 · 돌 다시 하기</small>
      </PushLink>
    </div>
  );
}

/** 팩 진도 (기기 → 서버 순서로), 홈과 오늘 할 일 화면에서. */
export function usePackProgress(base: PackSummary[]) {
  const packs = useMemo(() => withRounds(base), [base]);
  const [progress, setProgress] = useState<Record<string, { max: number; done: boolean; stages?: string[] }> | null>(null);
  useEffect(() => {
    let live = true;
    const read = () => {
      const p: Record<string, { max: number; done: boolean; stages?: string[] }> = {};
      for (const pk of packs) {
        const s = readProgress(pk.id);
        let done = false;
        try {
          done = !!localStorage.getItem(`pack-done:${pk.id}`);
        } catch {}
        p[pk.id] = { max: s?.max ?? s?.step ?? 0, done, stages: s?.stages };
      }
      if (live) setProgress(p);
    };
    const t = setTimeout(read, 0);
    pullProgress(packs.map((p) => p.id)).then(read);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [packs]);
  // 회독 · 사이클 돌까지 수백 개라 이름으로 바로 찾기
  const byId = useMemo(() => new Map(packs.map((p) => [p.id, p])), [packs]);
  const isDone = (id: string, k: number) => {
    const p = byId.get(id);
    const g = progress?.[id];
    return !!p && !!g && (g.done || (g.stages ? g.stages.includes(p.stages[k].key) : g.max >= p.stages[k].to));
  };
  return { ready: !!progress, isDone };
}

/** 홈 위 상자 둘째 줄 (시안 D): "오늘 3/6 · 50% ▬▬ 열기 ›" → 오늘 할 일. 분량 안 정했으면 시작하기. 분량 시트도 여기서 연다. */
export function TodayRow({
  packs,
  isDone,
  ready,
  plan,
  examDate,
}: {
  packs: PackSummary[];
  isDone: (packId: string, k: number) => boolean;
  ready: boolean;
  plan: PlanPrefs | null;
  examDate: string | null;
}) {
  const [day, setDay] = useState<Day | null>(null);
  const [sheet, setSheet] = useState(false);
  const [saved, setSaved] = useState<PlanPrefs | null>(null);
  // 분량 시트는 과목별 개수만 보냄 → 미룬 돌 설정은 그대로 둔다
  const active = saved ? { ...saved, defer: saved.defer ?? plan?.defer } : plan;
  const all = useMemo(() => withRounds(packs), [packs]);
  const q = useMemo(() => queues(all, isDone, active?.defer), [all, isDone, active?.defer]);
  const q1 = useMemo(() => firstRound(q), [q]);
  const total = packs.reduce((n, p) => n + p.stages.length, 0);
  const openSheet = useMemo(() => () => setSheet(true), []);
  useSheetEvent(openSheet);
  useEffect(() => {
    if (!ready || !active) return;
    const t = setTimeout(() => setDay(ensureDay(q, active)), 0);
    return () => clearTimeout(t);
    // the day's list is fixed once made
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, active]);

  const st = todayStats(day?.keys ?? [], isDone);
  return (
    <>
      {active ? (
        <PushLink href="/plan" className={styles.todayRow} data-done={(st.total > 0 && st.done === st.total) || undefined} aria-label={`오늘 할 일 ${st.done}/${st.total}, ${st.pct}%`}>
          <b>{day ? (st.total > 0 && st.done === st.total ? "오늘 100% 끝!" : `오늘 ${st.done}/${st.total} · ${st.pct}%`) : "오늘 할 일"}</b>
          <span className={styles.todayBar} aria-hidden="true">
            <i style={{ width: `${st.pct}%` }} />
          </span>
          <span className={styles.todayOpen}>열기</span>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </PushLink>
      ) : (
        <button type="button" className={styles.todayRow} data-new onClick={() => setSheet(true)}>
          <b>매일 커리큘럼 시작하기</b>
          <span className={styles.todayHint}>하루 분량만 정하면 돼요</span>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      )}
      {sheet && <PlanSheet plan={active} packs={packs} q={q1} total={total} examDate={examDate} onClose={() => setSheet(false)} onSaved={(p) => (setSaved(p), setSheet(false))} />}
    </>
  );
}
