"use client";

import { useRouter } from "next/navigation";
import { addTransitionType, startTransition, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Button } from "@/components/Button";
import { Mascot, useBuddyLine } from "@/components/Mascot";
import { StreakCelebration, type StreakNews } from "@/components/Streak";
import { LessonTeacher } from "./LessonTeacher";
import { HandwritingPad, type PadHandle } from "./HandwritingPad";
import { answerText, CARD, PRE, fillBlank, gradeObjective, lessonOrder, lessonResult, nextQueue, PRAISE, SAY, typeLabel, type Attempt, type ConceptCard, type LessonQuestion } from "@/lib/lesson";
import { ConceptCardStep, RecallStep, SayStep } from "./ConceptStep";
import type { Stone } from "@/lib/planner";
import { SUBJECTS } from "@/lib/setup";
import { aiMessage } from "@/lib/setupClient";
import { playCorrect, playWrong } from "@/lib/sound";
import { STAGE_LABEL } from "@/lib/todayView";
import { setStudying } from "@/lib/update";
import styles from "./lesson.module.css";

type EssayPoint = { point: string; score: number; met: boolean; why: string };
type Check = { correct: boolean; essay?: { points: EssayPoint[]; earned: number; total: number; feedback: string } };
type Finished = { accuracy: number; seconds: number; bestStreak: number };

const REPORT_REASONS = [
  { id: "wrong_answer", label: "정답이 틀렸어요" },
  { id: "unclear", label: "문제가 헷갈려요" },
  { id: "not_in_range", label: "시험 범위가 아니에요" },
  { id: "typo", label: "오타가 있어요" },
] as const;

/**
 * One stone, Duolingo-style: answer → 확인 → a green or red sheet slides up → 계속.
 * Grading is on the phone (instant); a wrong question comes back once at the end; the stone is saved when it's done.
 * `preview` never saves (screen gallery).
 */
export function LessonScreen({
  stone,
  questions,
  finishUrl = `/api/lesson/${encodeURIComponent(stone.id)}/finish`,
  doneTitle = "돌 하나 완료!",
  exitHref = "/",
  check: checkMode = false,
  cards = [],
  easier = {},
  preview,
}: {
  /** 내 실력 확인 (적응형): after a miss, the next question of that subject becomes its easier one */
  easier?: Record<string, LessonQuestion>;
  /** 이해하기: a 개념 설명 card before each concept's questions, and "내 말로 설명" at the end */
  cards?: ConceptCard[];
  /** 내 실력 확인: no repeats, quitting keeps what was answered, results per subject */
  check?: boolean;
  stone: Stone;
  questions: LessonQuestion[];
  /** where the finished answers go (today's stone, or an 오답 review) */
  finishUrl?: string;
  doneTitle?: string;
  exitHref?: string;
  preview?: { phase?: "checked"; correct?: boolean };
}) {
  const router = useRouter();
  const byId = useMemo(() => new Map([...questions, ...Object.values(easier)].map((q) => [q.id, q])), [questions, easier]);
  const cardOf = useMemo(() => new Map(cards.map((c) => [c.concept_id, c])), [cards]);
  const [queue, setQueue] = useState(() => lessonOrder(questions, cards));
  const [steps] = useState(() => new Set(lessonOrder(questions, cards)).size);
  const [retried, setRetried] = useState<ReadonlySet<string>>(() => new Set());
  // a ref too: the last answer must be in the save even when finishing in the same tap
  const attemptsRef = useRef<Attempt[]>([]);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [given, setGiven] = useState<unknown>(null);
  const [essay, setEssay] = useState("");
  // 서술형: write by hand (pencil/finger) or type; handwriting is read by the AI, checked, then graded
  const [pen, setPen] = useState(false);
  // decided on the phone after the first paint (the server cannot know the device)
  useEffect(() => {
    const t = setTimeout(() => setPen(essayPenDefault()), 0);
    return () => clearTimeout(t);
  }, []);
  const [ink, setInk] = useState(false);
  const [readBack, setReadBack] = useState<{ unsure: boolean } | null>(null);
  const [rechecked, setRechecked] = useState(false);
  const padRef = useRef<PadHandle>(null);
  const [grading, setGrading] = useState(false);
  const [gradeError, setGradeError] = useState<string | null>(null);
  const [check, setCheck] = useState<Check | null>(preview?.phase === "checked" ? { correct: preview.correct ?? true } : null);
  const [streak, setStreak] = useState(0);
  const [quitting, setQuitting] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reported, setReported] = useState(false);
  const [finished, setFinished] = useState<Finished | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [breakdown, setBreakdown] = useState<{ subject: string; right: number; total: number }[] | null>(null);
  // the streak just grew or the day is finished: shown after the results, like Duolingo
  const [streakNews, setStreakNews] = useState<StreakNews | null>(null);
  const [celebrating, setCelebrating] = useState(false);
  // 하루 = 한 번에 쭉: the next stone of today, and how far along the day is
  const [upNext, setUpNext] = useState<{ id: string; title: string; done: number; total: number } | null>(null);
  const [resting, setResting] = useState<number | null>(null);
  // the day's last stone ends with 백지 인출 (today's stones only)
  const [recalling, setRecalling] = useState(false);
  const todayStone = !checkMode && finishUrl.startsWith("/api/lesson/");
  const shownAt = useRef(0);
  const cheerLine = useBuddyLine("cheer");
  // AI 선생님: questions they helped with become 막힘 cards
  const [tutor, setTutor] = useState<{ at: string } | null>(null);
  const [highlight, setHighlight] = useState<string | null>(null);
  const helpedRef = useRef<Set<string>>(new Set());

  // 미리 찍어보기: a first guess before the card (not saved, not scored)
  const guessing = (queue[0] ?? "").startsWith(PRE);
  const q = byId.get(guessing ? queue[0].slice(PRE.length) : (queue[0] ?? ""));
  const isRetry = q ? retried.has(q.id) : false;
  const solved = steps - new Set(queue).size;
  const progress = Math.round((solved / Math.max(1, steps)) * 100);
  const subject = SUBJECTS.find((s) => s.id === stone.subject);

  // A study session: new versions wait until it's over.
  useEffect(() => {
    if (preview) return;
    setStudying(true);
    return () => setStudying(false);
  }, [preview]);

  // Hidden timer: starts when a question appears.
  useEffect(() => {
    shownAt.current = now();
  }, [queue]);

  function record(correct: boolean, extra: Partial<Attempt> = {}) {
    if (!q) return;
    if (guessing) {
      if (correct) playCorrect();
      else playWrong();
      return;
    }
    const ms = elapsedSince(shownAt.current);
    attemptsRef.current = [...attemptsRef.current, { id: q.id, correct, ms, retry: isRetry, given: extra.given ?? given, score: extra.score, helped: helpedRef.current.has(q.id) }];
    setAttempts(attemptsRef.current);
    setStreak((s) => (correct ? s + 1 : 0));
    if (correct) playCorrect();
    else playWrong();
  }

  function openTutor() {
    if (!q) return;
    helpedRef.current.add(q.id);
    setTutor({ at: q.id });
  }

  /** 답 보기: shown as a wrong answer (and a 막힘 card). */
  function reveal() {
    if (!q) return;
    setTutor(null);
    record(false, { given: null });
    setCheck({ correct: false });
  }

  function submit() {
    if (!q || given === null) return;
    const correct = gradeObjective(q, given);
    record(correct);
    setCheck({ correct });
  }

  /** 손글씨 → "AI가 읽은 내 글씨" (fix it, then grade). */
  async function readPen() {
    if (!q || grading) return;
    const image = padRef.current?.toJpeg();
    if (!image) return;
    setGrading(true);
    setGradeError(null);
    try {
      const res = (await (await fetch("/api/lesson/essay/read", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ questionId: q.id, image }) })).json()) as
        | { ok: true; text: string; unsure: boolean }
        | { ok: false; reason?: string };
      if (!res.ok) {
        setGradeError(res.reason === "nokey" ? "AI 열쇠를 먼저 연결해 주세요." : aiMessage(res.reason));
        return;
      }
      if (!res.text) {
        setGradeError("글씨를 읽지 못했어요. 조금 더 크게 써 볼까요?");
        return;
      }
      setEssay(res.text);
      setReadBack({ unsure: res.unsure });
    } catch {
      setGradeError("글씨를 보내지 못했어요. 인터넷을 확인하고 다시 눌러 주세요.");
    } finally {
      setGrading(false);
    }
  }

  /** "다시 봐줘": one more, careful grading; the new result replaces the first. */
  async function recheckEssay() {
    if (!q || grading || rechecked || !check?.essay) return;
    setGrading(true);
    setRechecked(true);
    try {
      const res = (await (await fetch("/api/lesson/essay", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ questionId: q.id, text: essay, recheck: true }) })).json()) as
        | { ok: true; grade: { points: EssayPoint[]; earned: number; total: number; correct: boolean; feedback: string } }
        | { ok: false; reason?: string };
      if (!res.ok) return;
      const list = attemptsRef.current;
      const last = list.map((a) => a.id).lastIndexOf(q.id);
      if (last >= 0) attemptsRef.current = list.map((a, i) => (i === last ? { ...a, correct: res.grade.correct, score: res.grade.earned } : a));
      setAttempts(attemptsRef.current);
      setCheck({ correct: res.grade.correct, essay: res.grade });
    } catch {
      // the first grade stays
    } finally {
      setGrading(false);
    }
  }

  async function submitEssay() {
    if (!q || grading) return;
    if (pen && !readBack) return void readPen();
    if (!essay.trim()) return;
    setGrading(true);
    setGradeError(null);
    try {
      const res = (await (await fetch("/api/lesson/essay", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ questionId: q.id, text: essay }) })).json()) as
        | { ok: true; grade: { points: EssayPoint[]; earned: number; total: number; correct: boolean; feedback: string } }
        | { ok: false; reason?: string };
      if (!res.ok) {
        setGradeError(res.reason === "nokey" ? "AI 열쇠를 먼저 연결해 주세요." : aiMessage(res.reason));
        return;
      }
      record(res.grade.correct, { given: essay.trim(), score: res.grade.earned });
      setCheck({ correct: res.grade.correct, essay: res.grade });
    } catch {
      setGradeError("채점하지 못했어요. 인터넷을 확인하고 다시 눌러 주세요.");
    } finally {
      setGrading(false);
    }
  }

  function switchPen(on: boolean) {
    setPen(on);
    try {
      localStorage.setItem("essay-input", on ? "pen" : "keys");
    } catch {}
  }

  function skipEssay() {
    if (!q) return;
    record(false, { given: null });
    // skipped essays don't come back
    advance(false, true);
  }

  function advance(correct = check?.correct ?? false, noRetry = false) {
    const r = new Set(retried);
    if ((noRetry || checkMode) && queue[0]) r.add(queue[0]);
    let next = guessing ? queue.slice(1) : nextQueue(queue, correct, r);
    // 적응형 check: a miss makes this subject's next question the easier one
    if (checkMode && !correct && q) {
      const subjectOf = (id: string) => (byId.get(id) as { subject?: string } | undefined)?.subject;
      const at = next.findIndex((id) => subjectOf(id) === subjectOf(q.id) && easier[id]);
      if (at >= 0) next = next.map((id, i) => (i === at ? easier[id].id : id));
    }
    setRetried(r);
    setCheck(null);
    setGiven(null);
    setEssay("");
    setInk(false);
    setReadBack(null);
    setRechecked(false);
    setReported(false);
    setTutor(null);
    setHighlight(null);
    setGradeError(null);
    if (next.length === 0) {
      void finish();
      return;
    }
    setQueue(next);
  }

  function send(complete: boolean) {
    return fetch(finishUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        complete,
        attempts: attemptsRef.current.map((a) => ({ questionId: a.id, correct: a.correct, ms: a.ms, retry: a.retry, given: a.given, score: a.score, helped: a.helped })),
      }),
    });
  }

  async function finish() {
    const result = lessonResult(attemptsRef.current);
    setQueue([]);
    setFinished({ accuracy: result.accuracy, seconds: result.seconds, bestStreak: result.bestStreak });
    if (preview) return;
    setSaving(true);
    setSaveFailed(false);
    try {
      const res = (await (await send(true)).json()) as {
        ok: boolean;
        subjects?: { subject: string; right: number; total: number }[];
        streak?: StreakNews;
        upNext?: { id: string; title: string } | null;
        doneToday?: number;
        totalToday?: number;
      };
      if (!res.ok) throw new Error("save");
      if (res.upNext && !checkMode) setUpNext({ ...res.upNext, done: res.doneToday ?? 0, total: res.totalToday ?? 0 });
      if (res.subjects) setBreakdown(res.subjects);
      if (res.streak && (res.streak.justKept || res.streak.justCompleted)) setStreakNews(res.streak);
    } catch {
      setSaveFailed(true);
    } finally {
      setSaving(false);
    }
  }

  async function report(reason: string) {
    if (!q) return;
    setReporting(false);
    setReported(true);
    if (preview) return;
    await fetch(`/api/questions/${q.id}/report`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reason }) }).catch(() => {});
  }

  /** Straight on to the next stone of today (the session never drops back home in between). */
  function goNext() {
    if (!upNext) return leave();
    markBreak(false);
    startTransition(() => {
      router.refresh();
      router.replace(`/lesson/${encodeURIComponent(upNext.id)}`);
    });
  }

  function leave() {
    // quitting a check part way still keeps what was answered
    if (checkMode && !finished && attemptsRef.current.length && !preview) void send(false).catch(() => {});
    startTransition(() => {
      addTransitionType("nav-back");
      router.refresh();
      router.replace(exitHref);
    });
  }

  const quitDialog = (
    <div className={styles.overlay} role="dialog" aria-modal="true" aria-label="그만할까요?">
      <div className={styles.modal}>
        <Mascot mood="sad" size={96} />
        <h2>정말 그만할까요?</h2>
        <p>이 돌은 처음부터 다시 풀어야 해요.</p>
        <Button variant="primary" onClick={() => setQuitting(false)}>
          계속 풀기
        </Button>
        <button type="button" className={styles.quit} onClick={leave}>
          그만하기
        </button>
      </div>
    </div>
  );

  // ── Finished ──────────────────────────────────────────────────────────────
  if (finished && celebrating && streakNews) return <StreakCelebration news={streakNews} onDone={upNext ? goNext : leave} />;
  if (finished && resting !== null) return <RestScreen seconds={resting} onDone={goNext} />;
  if (finished && recalling) return <RecallStep preview={!!preview} onDone={() => (streakNews ? setCelebrating(true) : leave())} />;
  if (finished) {
    const m = Math.floor(finished.seconds / 60);
    const s = finished.seconds % 60;
    return (
      <div className={styles.done}>
        <div className={styles.doneTop}>
          <Mascot mood="cheer" size={160} />
          <h1 className={styles.doneTitle}>{doneTitle}</h1>
          <p className={styles.doneLine}>{cheerLine}</p>
        </div>
        {breakdown && (
          <ul className={styles.breakdown}>
            {breakdown.map((b) => {
              const subject = SUBJECTS.find((s) => s.id === b.subject);
              const note = b.right === b.total ? "아는 건 건너뛸게요" : b.right === 0 ? "처음부터 차근차근 해요" : "틀린 개념부터 먼저 해요";
              return (
                <li key={b.subject} style={{ "--c": subject?.color ?? "var(--blue)" } as CSSProperties}>
                  <b>{subject?.name ?? b.subject}</b>
                  <span>
                    {b.right}/{b.total} 맞힘 · {note}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        <div className={styles.stats}>
          <div className={styles.stat} data-tone="green">
            <span>정답률</span>
            <b>{finished.accuracy}%</b>
          </div>
          <div className={styles.stat} data-tone="blue">
            <span>걸린 시간</span>
            <b>{m > 0 ? `${m}:${String(s).padStart(2, "0")}` : `${s}초`}</b>
          </div>
          <div className={styles.stat} data-tone="orange">
            <span>최고 연속</span>
            <b>{finished.bestStreak}</b>
          </div>
        </div>
        {saveFailed && (
          <p className={styles.saveError} role="alert">
            기록을 저장하지 못했어요. 인터넷을 확인하고 다시 눌러 주세요.
          </p>
        )}
        <div className={styles.footerPlain}>
          {saveFailed ? (
            <Button variant="primary" onClick={() => void finish()} busy={saving}>
              다시 저장하기
            </Button>
          ) : upNext ? (
            <>
              {breakDue() && (
                <div className={styles.restAsk}>
                  <b>20분 넘게 달렸어요!</b>
                  <span>1분만 눈 쉬었다 가면 더 잘 들어와요.</span>
                  <button type="button" onClick={() => setResting(60)}>
                    1분 쉬기
                  </button>
                </div>
              )}
              <Button variant="primary" onClick={() => (streakNews ? setCelebrating(true) : goNext())} busy={saving}>
                다음 돌로 ({upNext.done + 1}/{upNext.total})
              </Button>
              <p className={styles.upNext}>다음: {upNext.title}</p>
              <button type="button" className={styles.skip} onClick={leave}>
                오늘은 여기까지
              </button>
            </>
          ) : (
            <Button variant="primary" onClick={() => (todayStone ? setRecalling(true) : streakNews ? setCelebrating(true) : leave())} busy={saving}>
              {todayStone ? "마무리하기" : "계속"}
            </Button>
          )}
        </div>
      </div>
    );
  }

  // ── 개념 설명 카드 / 내 말로 설명 (not questions: nothing to grade) ─────────
  const head = queue[0] ?? "";
  const card = head.startsWith(CARD) ? cardOf.get(head.slice(CARD.length)) : head.startsWith(SAY) ? cardOf.get(head.slice(SAY.length)) : undefined;
  if (card) {
    const stepOn = () => {
      const next = queue.slice(1);
      if (next.length === 0) void finish();
      else setQueue(next);
    };
    return (
      <div className={styles.screen}>
        <header className={styles.head}>
          <button type="button" className={styles.close} aria-label="그만하기" onClick={() => setQuitting(true)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            </svg>
          </button>
          <div className={styles.barWrap}>
            <div className={styles.bar} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} aria-label="진행">
              <i style={{ width: `${progress}%` }} />
            </div>
          </div>
        </header>
        {head.startsWith(CARD) ? (
          <ConceptCardStep key={head} card={card} subject={subject?.name ?? ""} onNext={stepOn} />
        ) : (
          <SayStep key={head} card={card} subject={subject?.name ?? ""} preview={!!preview} onNext={stepOn} />
        )}
        {quitting && quitDialog}
      </div>
    );
  }

  if (!q) return null;

  const answered = q.type === "essay" ? (pen && !readBack ? ink : essay.trim().length > 0) : given !== null;
  const correctTone = check?.correct ? "right" : "wrong";
  const praise = PRAISE[(attempts.length + q.id.length) % PRAISE.length];

  return (
    <div className={styles.screen}>
      <header className={styles.head}>
        <button type="button" className={styles.close} aria-label="그만하기" onClick={() => setQuitting(true)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          </svg>
        </button>
        <div className={styles.barWrap}>
          {streak >= 2 && <span className={styles.combo}>{streak}연속!</span>}
          <div className={styles.bar} data-hot={streak >= 3 || undefined} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} aria-label="진행">
            <i style={{ width: `${progress}%` }} />
          </div>
        </div>
        {!checkMode && (
          <button type="button" className={styles.teacherButton} aria-label="AI 선생님 부르기" onClick={() => openTutor()}>
            <Mascot mood="think" size={36} />
          </button>
        )}
      </header>

      <main className={styles.body} key={q.id + (isRetry ? "-again" : "")}>
        <p className={styles.kind}>
          {guessing ? <span className={styles.again}>먼저 찍어보기</span> : isRetry ? <span className={styles.again}>다시 풀기</span> : <span>{typeLabel(q.type)}</span>}
          <span className={styles.chip}>
            {checkMode ? "내 실력 확인" : `${subject?.name} · ${STAGE_LABEL[stone.stage]}`}
          </span>
        </p>
        {q.type === "blank" ? (
          <BlankPrompt q={q} given={given as number | null} onClear={() => !check && setGiven(null)} />
        ) : (
          <h1 className={styles.prompt}>{marked(q.prompt, highlight)}</h1>
        )}
        <p className={styles.source}>근거 · {q.evidence}</p>

        {q.type === "ox" && (
          <div className={styles.ox} role="radiogroup" aria-label="O 또는 X">
            {[true, false].map((v) => (
              <button key={String(v)} type="button" role="radio" aria-checked={given === v} className={styles.oxCard} data-v={v ? "o" : "x"} disabled={!!check} onClick={() => setGiven(v)}>
                {v ? "O" : "X"}
              </button>
            ))}
          </div>
        )}

        {q.type === "choice" && (
          <div className={styles.choices} role="radiogroup" aria-label="보기">
            {q.choices.map((c, i) => (
              <button
                key={i}
                type="button"
                role="radio"
                aria-checked={given === i}
                className={styles.choice}
                data-result={check ? (i === q.answer ? "right" : given === i ? "wrong" : undefined) : undefined}
                disabled={!!check}
                onClick={() => setGiven(i)}
              >
                <span className={styles.num}>{i + 1}</span>
                <span>{c}</span>
              </button>
            ))}
          </div>
        )}

        {q.type === "blank" && (
          <div className={styles.tiles} aria-label="낱말">
            {q.choices.map((c, i) =>
              given === i ? (
                <span key={i} className={styles.tileGhost} aria-hidden="true">
                  {c}
                </span>
              ) : (
                <button key={i} type="button" className={styles.tile} disabled={!!check} onClick={() => setGiven(i)}>
                  {c}
                </button>
              ),
            )}
          </div>
        )}

        {q.type === "essay" && (
          <div className={styles.essay}>
            {!check && !readBack && (
              <div className={styles.inputMode} role="group" aria-label="쓰는 방법">
                <button type="button" aria-pressed={pen} onClick={() => switchPen(true)} disabled={grading}>
                  ✍️ 손글씨
                </button>
                <button type="button" aria-pressed={!pen} onClick={() => switchPen(false)} disabled={grading}>
                  ⌨️ 키보드
                </button>
              </div>
            )}
            {pen && !readBack ? (
              <HandwritingPad ref={padRef} disabled={!!check || grading} onChange={setInk} />
            ) : (
              <>
                {readBack && !check && (
                  <p className={styles.readBack}>
                    AI가 읽은 내 글씨예요. 틀린 글자를 고친 뒤 채점해요.{readBack.unsure ? " □는 못 읽은 글자예요." : ""}
                  </p>
                )}
                <textarea
                  className={styles.textarea}
                  value={essay}
                  onChange={(e) => setEssay(e.target.value)}
                  placeholder="여기에 답을 써요. 핵심 단어가 들어가면 부분 점수를 받아요."
                  maxLength={1500}
                  disabled={!!check || grading}
                  aria-label="서술형 답"
                />
                {readBack && !check && (
                  <button
                    type="button"
                    className={styles.skip}
                    onClick={() => {
                      setReadBack(null);
                      setEssay("");
                      setInk(false);
                    }}
                    disabled={grading}
                  >
                    다시 손으로 쓸게요
                  </button>
                )}
              </>
            )}
            {grading && (
              <p className={styles.gradingNote}>
                <Mascot mood="think" size={44} /> 채점하는 중이에요…
              </p>
            )}
            {gradeError && (
              <p className={styles.gradeError} role="alert">
                {gradeError}
              </p>
            )}
          </div>
        )}
      </main>

      {!check && (
        <footer className={styles.footer}>
          {q.type === "essay" ? (
            <>
              <Button variant="primary" onClick={submitEssay} disabled={!answered} busy={grading}>
                {pen && !readBack ? "글씨 읽기" : "채점하기"}
              </Button>
              <button type="button" className={styles.skip} onClick={skipEssay} disabled={grading}>
                지금은 건너뛸게요
              </button>
            </>
          ) : (
            <Button variant="primary" onClick={submit} disabled={!answered}>
              확인
            </Button>
          )}
        </footer>
      )}

      {check && (
        <section className={styles.sheet} data-tone={correctTone} aria-live="assertive">
          <div className={styles.sheetTop}>
            <Mascot mood={check.correct ? "cheer" : "sad"} size={64} />
            <div className={styles.sheetText}>
              <h2>{guessing ? (check.correct ? "감이 좋은데요!" : "괜찮아요, 이제 배울 거예요") : check.correct ? praise : check.essay ? `${check.essay.earned}/${check.essay.total}점` : "아쉬워요"}</h2>
              {!check.correct && !check.essay && (
                <p>
                  정답: <b>{answerText(q)}</b>
                </p>
              )}
            </div>
            <button type="button" className={styles.flag} aria-label="이 문제 이상해요" onClick={() => setReporting(true)} disabled={reported}>
              {reported ? "신고됨" : "신고"}
            </button>
          </div>
          {check.essay && (
            <ul className={styles.points}>
              {check.essay.points.map((p, i) => (
                <li key={i} data-met={p.met || undefined}>
                  <b>{p.met ? "✓" : "✕"}</b>
                  <span>
                    {p.point} <small>({p.score}점)</small>
                    {p.why && <em>{p.why}</em>}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {(check.essay?.feedback || q.explanation) && <p className={styles.explain}>{check.essay?.feedback || q.explanation}</p>}
          {check.essay && !rechecked && !preview && (
            <button type="button" className={styles.askWhy} onClick={recheckEssay} disabled={grading}>
              {grading ? "다시 보는 중…" : "채점이 이상해요, 다시 봐줘"}
            </button>
          )}
          {guessing && <p className={styles.explain}>찍어 본 건 점수에 안 들어가요. 다음 카드에서 왜 그런지 배우고, 이 문제를 한 번 더 풀어요.</p>}
          {!check.correct && !checkMode && !guessing && (
            <button type="button" className={styles.askWhy} onClick={() => openTutor()}>
              AI 선생님한테 왜 틀렸는지 물어보기
            </button>
          )}
          {!check.correct && !checkMode && !guessing && (
            // 강의 찾기: a search, never a made-up link (원 #42)
            <a
              className={styles.askWhy}
              href={`https://www.youtube.com/results?search_query=${encodeURIComponent(`${subject?.name ?? ""} ${stone.title.split(" · ")[0]} 개념 강의`)}`}
              target="_blank"
              rel="noreferrer"
            >
              유튜브에서 이 개념 강의 찾기
            </a>
          )}
          <Button variant="primary" className={styles.sheetButton} onClick={() => advance()}>
            {guessing ? "개념 배우러 가기" : check.correct ? "계속" : "알겠어요"}
          </Button>
        </section>
      )}

      {tutor && (
        <LessonTeacher
          q={q}
          given={q.type === "essay" ? essay : given}
          answered={!!check}
          preview={!!preview}
          onHighlight={setHighlight}
          onClose={() => setTutor(null)}
          onReveal={reveal}
        />
      )}

      {quitting && quitDialog}

      {reporting && (
        <div className={styles.overlay} role="dialog" aria-modal="true" aria-label="이 문제 이상해요">
          <div className={styles.modal}>
            <h2>어떤 점이 이상해요?</h2>
            <div className={styles.reasons}>
              {REPORT_REASONS.map((r) => (
                <button key={r.id} type="button" className={styles.reason} onClick={() => void report(r.id)}>
                  {r.label}
                </button>
              ))}
            </div>
            <button type="button" className={styles.quit} onClick={() => setReporting(false)}>
              닫기
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Pen by default on tablets (and whatever was picked last time). */
function essayPenDefault() {
  if (typeof window === "undefined") return false;
  try {
    const saved = localStorage.getItem("essay-input");
    if (saved) return saved === "pen";
  } catch {}
  return window.matchMedia?.("(pointer: coarse) and (min-width: 700px)").matches ?? false;
}

/** The question text with the teacher's highlighter on one phrase. */
function marked(text: string, phrase: string | null) {
  const i = phrase ? text.indexOf(phrase) : -1;
  if (!phrase || i < 0) return text;
  return (
    <>
      {text.slice(0, i)}
      <mark>{phrase}</mark>
      {text.slice(i + phrase.length)}
    </>
  );
}

/** Hidden timer helpers (outside render). */
function now() {
  return performance.now();
}
function elapsedSince(start: number) {
  return Math.round(performance.now() - start);
}

/** Blank question: the sentence with a slot; the picked tile sits in the slot (tap it to take it back). */
function BlankPrompt({ q, given, onClear }: { q: LessonQuestion; given: number | null; onClear: () => void }) {
  const [before, after] = fillBlank(q.prompt);
  return (
    <h1 className={styles.prompt}>
      {before}
      {given === null ? (
        <span className={styles.slot} aria-label="빈칸" />
      ) : (
        <button type="button" className={styles.slotFilled} onClick={onClear}>
          {q.choices[given]}
        </button>
      )}
      {after}
    </h1>
  );
}

const BREAK_KEY = "study-last-break";
const BREAK_EVERY_MS = 20 * 60_000;

/** 20 minutes since the session started or the last rest → offer a 1-minute break. */
function breakDue() {
  try {
    const last = Number(sessionStorage.getItem(BREAK_KEY) ?? 0);
    if (!last) {
      sessionStorage.setItem(BREAK_KEY, String(Date.now()));
      return false;
    }
    return Date.now() - last >= BREAK_EVERY_MS;
  } catch {
    return false;
  }
}

function markBreak(rested: boolean) {
  try {
    if (rested || !sessionStorage.getItem(BREAK_KEY)) sessionStorage.setItem(BREAK_KEY, String(Date.now()));
  } catch {}
}

/** 쉬는 시간: a calm minute, then straight back in (or sooner). */
function RestScreen({ seconds, onDone }: { seconds: number; onDone: () => void }) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    markBreak(true);
    const t = setInterval(() => setLeft((n) => Math.max(0, n - 1)), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (left === 0) onDone();
  }, [left, onDone]);
  return (
    <div className={styles.done}>
      <div className={styles.doneTop}>
        <Mascot mood="cheer" size={140} />
        <h1 className={styles.doneTitle}>쉬는 시간 {left}초</h1>
        <p className={styles.doneLine}>먼 곳을 보고, 물 한 모금. 끝나면 바로 이어서 해요.</p>
      </div>
      <div className={styles.footerPlain}>
        <Button variant="primary" onClick={onDone}>
          바로 계속할래요
        </Button>
      </div>
    </div>
  );
}
