"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/Button";
import { Mascot } from "@/components/Mascot";
import { PushLink } from "@/components/PushLink";
import type { Pack, PackLine, PackNote, PackQuestion } from "@/lib/packs";
import { playCorrect, playWrong } from "@/lib/sound";
import { setStudying } from "@/lib/update";
import lesson from "../../lesson/[id]/lesson.module.css";
import styles from "./pack.module.css";
import { OrderDrill, RestoreDrill, ScrambleDrill, TypeCloze, type DrillScore } from "./Drills";
import { MemorizeDrill, VocabDrill } from "./Memorize";
import { CIRCLED, QuestionText } from "./QuestionText";
import { AskContext, MiniChat, useAsk } from "./MiniChat";
import { logActivity, startActivity } from "@/lib/packActivity";
import { pushProgress, pullProgress } from "@/lib/progressSync";
import { studyDate } from "@/lib/setup";
import { openWrongs, packKey, packStages, packSteps, partQuestions, reasonLine, type DrillKind, type PackResult, type QuizKey, type StepDef } from "@/lib/packSteps";

type Result = PackResult;
/** `left` = 지난 회차에서 못 고친 오답 (다시 시작해도 오답 노트에 남게). */
type Saved = { step: number; max?: number; stages?: string[]; doneAt?: Record<string, string>; t?: number; results: Result[]; left?: Result[]; marked: number[]; started: number; ended?: number; done?: string; drills?: Partial<Record<DrillKind, DrillScore>> };

const QUIZ_LABEL: Record<string, string> = {
  checks: "3 · 이해 확인",
  practice1: "7 · 실전 1단계 (기본)",
  practice2: "8 · 실전 2단계 (내신형)",
  practice3: "9 · 실전 3단계 (심화·서술형)",
  deep: "11 · 내신 심화 문제",
};
const partLabel = (key: string) => (key.startsWith("part") ? `소단원 평가 ${Number(key.slice(4)) + 1}` : "");
const QUOTES = [
  "천 리 길도 한 걸음부터. 오늘 한 걸음은 끝났어요.",
  "공부는 엉덩이로 한다. 오늘 엉덩이 합격.",
  "어제의 내가 오늘의 나를 만들었다. 내일의 나를 위해 오늘 한 칸 더.",
  "외운 건 잊어도 다시 외운 건 오래 간다.",
  "1등급은 재능이 아니라 회독 수다.",
  "지금 힘든 건 실력이 늘고 있다는 증거.",
  "시험장에서 '이거 했던 거다'가 나오게 만드는 게 오늘이야.",
];

const keyOf = packKey;
function load(id: string): Saved | null {
  try {
    const raw = localStorage.getItem(keyOf(id));
    return raw ? (JSON.parse(raw) as Saved) : null;
  } catch {
    return null;
  }
}
/** Called from events only (it stamps the time). Also sent to the server so other devices continue here. */
function save(id: string, s: Saved) {
  s.t = Date.now();
  try {
    localStorage.setItem(keyOf(id), JSON.stringify(s));
  } catch {}
  pushProgress(id, s);
}

/** "[[word]]" pieces of a cloze line. */
function clozeParts(cloze: string): { text: string; blank: boolean }[] {
  return cloze.split(/(\[\[[^\]]+\]\])/).filter(Boolean).map((p) => (p.startsWith("[[") ? { text: p.slice(2, -2), blank: true } : { text: p, blank: false }));
}

/** Lines whose words show up in a missing point (보강: 빠진 곳의 근거 문장). */
function linesFor(point: string, lines: PackLine[]): PackLine[] {
  const words = (point.match(/[가-힣A-Za-z0-9]{2,}/g) ?? []).map((w) => w.replace(/(은|는|이|가|을|를|의|에|로|와|과)$/, "")).filter((w) => w.length >= 2);
  return lines
    .map((l) => ({ l, n: words.filter((w) => `${l.text} ${l.meaning} ${(l.notes ?? []).join(" ")}`.includes(w)).length }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n)
    .slice(0, 2)
    .map((x) => x.l);
}

function answerText(q: PackQuestion): string {
  if (q.type === "ox") return q.answer ? "O" : "X";
  if (q.type === "essay") return q.model;
  return q.choices[q.answer] ?? "";
}

/**
 * 공부 팩 하나 = 하루 공부 (docs/curriculum-v2.md 사용자 순서):
 * 오늘 범위 → 앞뒤 사정 → 개념 설명(모든 문장) → 이해 확인 → 빈칸 → 서술형 설명(+보강 1·2·3차) → 실전 1·2·3 →
 * 개념 복습(회독) → 내신 심화 → 오답 노트 → 오늘 기록 → 마무리. Progress stays on this device.
 */
type SessionProps = { pack: Pack; prev: { id: string; title: string } | null; startAt?: "wrongs" | number; mine?: PackNote[] };

/** The session + the 미니 채팅 any screen can open from its header. */
export function PackSession(props: SessionProps) {
  const [open, setOpen] = useState(false);
  const [topic, setTopic] = useState("");
  const ask = useMemo(() => ({ open: () => setOpen((o) => !o), setTopic }), []);
  return (
    <AskContext.Provider value={ask}>
      <Session {...props} />
      <MiniChat packId={props.pack.id} topic={topic} open={open} onClose={() => setOpen(false)} />
    </AskContext.Provider>
  );
}

function Session({ pack, prev, startAt, mine = [] }: SessionProps) {
  const router = useRouter();
  const steps = useMemo<StepDef[]>(() => packSteps(pack, mine.length > 0), [pack, mine.length]);
  // 내 자료 문제는 AI가 고른 단계로 (기본: 이해 확인)
  const mineQuestions = (key: QuizKey) => mine.filter((n) => (n.stage ?? "checks") === key).flatMap((n) => n.questions);

  const [state, setState] = useState<Saved>({ step: 0, results: [], marked: [], started: 0 });
  const [ready, setReady] = useState(false);
  const [reporting, setReporting] = useState(false);
  const top = useRef<HTMLDivElement>(null);

  // the device remembers where this pack stopped (the server has no pack records yet)
  useEffect(() => {
    let live = true;
    // the server's copy first (another device may be ahead), then this device's
    pullProgress([pack.id]).then(() => {
      if (!live) return;
      const saved = load(pack.id);
      // 끝낸 팩을 다시 시작하면 새 회차, 못 고친 오답은 들고 간다
      const base: Saved = saved && !saved.done ? saved : { step: 0, results: [], left: openWrongs(saved), marked: [], started: Date.now() };
      if (startAt === "wrongs") base.step = steps.findIndex((s) => s.kind === "wrongs");
      else if (typeof startAt === "number") base.step = packStages(steps)[startAt]?.from ?? base.step;
      setState(base);
      setReady(true);
    });
    return () => {
      live = false;
    };
  }, [pack.id, startAt, steps]);

  useEffect(() => {
    setStudying(true);
    return () => setStudying(false);
  }, []);
  // 공부 시간·푼 문제를 기록 (연속·기록·친구 화면)
  useEffect(() => startActivity(pack.id), [pack.id]);

  function update(next: Partial<Saved>) {
    setState((s) => {
      const merged = { ...s, ...next };
      merged.max = Math.max(merged.max ?? 0, merged.step);
      // stones finished, by name, so later content edits don't move them
      const passed = packStages(steps).filter((st) => merged.max! >= st.to).map((st) => st.key);
      merged.stages = [...new Set([...(merged.stages ?? []), ...passed])];
      // 돌을 끝낸 날 (기억 지키기 1·3·7·14일, 오늘 복습이 씀)
      const day = studyDate(new Date());
      for (const key of passed) if (!merged.doneAt?.[key]) merged.doneAt = { ...merged.doneAt, [key]: day };
      save(pack.id, merged);
      return merged;
    });
  }
  // a stone on the home path is one stage: started from it, the session ends where that stage ends
  const stage = typeof startAt === "number" ? packStages(steps)[startAt] : undefined;
  function go(step: number) {
    const to = Math.max(0, Math.min(steps.length - 1, step));
    logActivity("step");
    if (stage && state.step < stage.to && to >= stage.to && to > state.step) {
      update({ step: to });
      router.push("/");
      return;
    }
    // the clock is read here (an event), never while rendering
    update({ step: to, ...(steps[to].kind === "report" ? { ended: Date.now() } : {}) });
    top.current?.scrollIntoView({ block: "start" });
    window.scrollTo(0, 0);
  }
  const next = () => go(state.step + 1);
  function record(key: QuizKey, i: number, ok: boolean, given: string) {
    logActivity("answer", ok);
    setState((s) => {
      const merged = { ...s, results: [...s.results.filter((r) => !(r.key === key && r.i === i)), { key, i, ok, given }] };
      save(pack.id, merged);
      return merged;
    });
  }
  function finish() {
    const done = { ...state, max: steps.length - 1, done: new Date().toISOString() };
    save(pack.id, done);
    try {
      localStorage.setItem(`pack-done:${pack.id}`, done.done!);
    } catch {}
    router.push("/");
  }

  const questionsOf = (key: QuizKey): PackQuestion[] =>
    key === "checks" ? [...pack.checks, ...mineQuestions(key)] : key === "practice1" ? [...pack.practice1, ...mineQuestions(key)] : key === "practice2" ? [...pack.practice2, ...mineQuestions(key)] : key === "practice3" ? [...pack.practice3, ...mineQuestions(key)] : key === "deep" ? [...pack.deep.questions, ...mineQuestions(key)] : key.startsWith("part") ? partQuestions(pack, Number(key.slice(4))) : [];
  const wrong = openWrongs(state);
  // 오답 다시 풀기: 시작할 때의 목록을 고정 (맞히면 목록에서 빠지니까)
  const [retry, setRetry] = useState<Result[] | null>(null);

  // 미니 채팅의 '지금 화면' (문제 화면은 Quiz가 직접 알려 준다)
  const ask = useAsk();
  const here = steps[state.step];
  useEffect(() => {
    if (!ready || !here || here.kind === "quiz" || here.kind === "partQuiz") return;
    const shown =
      here.kind === "lines"
        ? pack.lines.slice(here.from, here.to).map((l) => `${l.text}\n(풀이) ${l.meaning}`).join("\n\n")
        : here.kind === "explain"
          ? `서술형 설명 연습: ${pack.explain[here.index].prompt}\n들어가야 할 내용: ${pack.explain[here.index].points.join(" / ")}`
          : here.kind === "keys"
            ? pack.keys.map((k) => `${k.term}: ${k.meaning}`).join("\n")
            : `${pack.title} 공부 중 (${here.kind})`;
    ask?.setTopic(shown);
  }, [ready, here, pack, ask]);

  if (!ready) return <div className={lesson.screen} />;
  const step = steps[state.step];
  const progress = Math.round((state.step / (steps.length - 1)) * 100);

  let label = "";
  let body: ReactNode = null;
  let footer: ReactNode = (
    <Button variant="primary" onClick={next}>
      다음
    </Button>
  );

  switch (step.kind) {
    case "intro": {
      label = "오늘 범위";
      if (pack.cram) {
        const left = pack.cram.deadline ? Math.ceil((Date.parse(pack.cram.deadline) - Date.parse(new Date().toISOString().slice(0, 10))) / 86_400_000) : null;
        body = (
          <>
            <h1 className={lesson.prompt}>{pack.title}</h1>
            <p className={styles.sub}>
              {pack.cram.kind === "cram" ? "⚡ 벼락치기" : pack.cram.kind === "review" ? "복습 · 매일 새로 만들어져요" : "🪨 문제 모음"}
              {left !== null ? ` · ${left <= 0 ? "오늘 마감" : `마감까지 ${left}일`}` : ""}
            </p>
            {pack.cram.goal && (
              <div className={styles.callout}>
                <b>{pack.cram.kind === "review" ? "이건 뭐예요?" : "목표"}</b>
                <span>{pack.cram.goal}</span>
              </div>
            )}
            {pack.cram.essence && (pack.lines.length > 0 || pack.checks.length > 0) && <Essence id={pack.id} />}
            <div className={styles.card}>
              <b className={styles.cardTitle}>할 순서</b>
              <ol className={styles.order}>
                {pack.cram.kind === "cram" ? (
                  <>
                    <li>원문 {pack.lines.length}문장 읽기 (몇 개씩 끊고 바로 확인)</li>
                    <li>확인 문제 {pack.checks.length}개</li>
                    <li>빈칸 직접 쓰기 → 순서 배열{pack.cram.verbatim ? " → 원문 복원 → 본문암기 5단계 (토씨까지)" : ""}</li>
                  </>
                ) : pack.cram.kind === "review" ? (
                  <>
                    <li>핵심 문장 {pack.lines.length}개 다시 보기</li>
                    <li>가리고 고르기 + 못 고친 오답 {pack.checks.length}문제</li>
                    {pack.lines.length > 0 && <li>빈칸 직접 쓰기</li>}
                  </>
                ) : (
                  <li>문제 {pack.checks.length}개</li>
                )}
                <li>오답 다시 풀기 → 기록</li>
              </ol>
            </div>
          </>
        );
        footer = (
          <Button variant="primary" onClick={next}>
            {state.results.length ? "이어서 하기" : "시작하기"}
          </Button>
        );
        break;
      }
      const prevSaved = prev ? load(prev.id) : null;
      const prevWrong = openWrongs(prevSaved).length;
      body = (
        <>
          <h1 className={lesson.prompt}>{pack.title}</h1>
          <p className={styles.sub}>
            {pack.book}
            {pack.pages ? ` · ${pack.pages}` : ""}
          </p>
          {prev && prevWrong > 0 && (
            <div className={styles.callout}>
              <b>지난 범위 먼저 복습할까요?</b>
              <span>
                {prev.title}에서 틀린 {prevWrong}문제가 남아 있어요. 5분이면 돼요.
              </span>
              <PushLink href={`/study/${prev.id}?start=wrongs`} className={styles.calloutButton}>
                지난 오답 먼저 하기
              </PushLink>
            </div>
          )}
          <div className={styles.card}>
            <b className={styles.cardTitle}>오늘 할 순서</b>
            <ol className={styles.order}>
              <li>앞뒤 사정</li>
              <li>개념 설명 · 문장 {pack.lines.length}개 전부 (몇 쪽씩 끊고 바로 확인 문제)</li>
              <li>이해 확인 {pack.checks.length}문제</li>
              <li>암기: 빈칸 직접 쓰기 → 순서 배열{pack.subject === "english" ? " → 단어 철자 → 단어 배열 영작 → 해석 보고 영어로 → 본문암기 5단계(문단마다)" : ""} (모든 문장)</li>
              <li>서술형 설명 {pack.explain.length}개 → 빠진 곳 보강 (1·2·3차)</li>
              <li>
                실전 1·2·3단계 {pack.practice1.length + pack.practice2.length + pack.practice3.length}문제
              </li>
              <li>개념 복습 (회독: 빈칸 30% → 전부 → 백지)</li>
              <li>내신 심화 + 심화 문제 {pack.deep.questions.length}개</li>
              <li>오답 노트 → 오늘 기록 → 마무리</li>
            </ol>
          </div>
        </>
      );
      footer = (
        <Button variant="primary" onClick={next}>
          {state.results.length ? "이어서 하기" : "시작하기"}
        </Button>
      );
      break;
    }
    case "context":
      label = "1 · 앞뒤 사정";
      body = (
        <>
          <h1 className={lesson.prompt}>무슨 일이 왜 일어났는지부터</h1>
          <div className={styles.flow}>
            {pack.context.map((c, i) => (
              <div key={i}>
                <b>{c.label}</b>
                <p>{c.text}</p>
              </div>
            ))}
          </div>
        </>
      );
      break;
    case "lines": {
      label = step.parts > 1 ? `개념 ${step.part + 1}/${step.parts} · ${step.label} (${step.n}/${step.total})` : `2 · 개념 설명 (${step.n}/${step.total})`;
      body = (
        <>
          <h1 className={lesson.prompt}>한 문장도 빼지 않고</h1>
          <div className={styles.lines}>
            {pack.lines.slice(step.from, step.to).map((l, i) => (
              <LineCard key={step.from + i} line={l} />
            ))}
          </div>
        </>
      );
      break;
    }
    case "partQuiz": {
      const key: QuizKey = `part${step.part}`;
      const qs = questionsOf(key);
      if (!qs.length) {
        label = `개념 ${step.part + 1}/${step.parts} · 바로 확인`;
        body = <p className={styles.sub}>이 쪽은 확인 문제가 없어요. 다음으로 넘어가요.</p>;
        break;
      }
      return (
        <Quiz
          lines={pack.lines}
          key={key}
          title={`개념 ${step.part + 1}/${step.parts} · ${step.label} 바로 확인`}
          questions={qs}
          answered={state.results.filter((r) => r.key === key)}
          progress={progress}
          onAnswer={(i, ok, given) => record(key, i, ok, given)}
          onDone={next}
          onBack={() => go(state.step - 1)}
          onReport={() => setReporting(true)}
          reportSheet={reporting && <ReportSheet packId={pack.id} onClose={() => setReporting(false)} />}
        />
      );
    }
    case "keys":
      label = "2 · 개념 설명 · 꼭 외울 것";
      body = (
        <>
          <h1 className={lesson.prompt}>단어·표현 {pack.keys.length}개{pack.grammar?.length ? ` + 문법 ${pack.grammar.length}개` : ""}</h1>
          <ul className={styles.keys}>
            {pack.keys.map((k) => (
              <li key={k.term}>
                <b>{k.term}</b>
                <span>{k.meaning}</span>
                {k.example && <em>{k.example}</em>}
              </li>
            ))}
          </ul>
          {pack.grammar?.map((g) => (
            <div key={g.point} className={styles.card}>
              <b className={styles.cardTitle}>{g.point}</b>
              <p>{g.explain}</p>
              <ul className={styles.examples}>
                {g.examples.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
              {g.trap && <p className={styles.trap}>⚠️ 함정: {g.trap}</p>}
            </div>
          ))}
        </>
      );
      break;
    case "mine":
      label = "2 · 개념 설명 · 내가 추가한 자료";
      body = (
        <>
          <h1 className={lesson.prompt}>내 자료 {mine.length}개</h1>
          <p className={styles.sub}>내가 이 단원에 올린 필기·메모예요. AI가 뽑은 핵심부터 외우고, 문제는 이해 확인에 같이 나와요.</p>
          {mine.map((n) => (
            <div key={n.id} className={styles.card}>
              {n.points.length > 0 && (
                <ul className={styles.examples}>
                  {n.points.map((pt) => (
                    <li key={pt}>{pt}</li>
                  ))}
                </ul>
              )}
              <details>
                <summary>올린 원문 보기</summary>
                <p className={styles.pre}>{n.text}</p>
              </details>
            </div>
          ))}
        </>
      );
      break;
    case "quiz":
      return (
        <Quiz
          lines={pack.lines}
          key={step.key}
          title={QUIZ_LABEL[step.key]}
          questions={questionsOf(step.key)}
          answered={state.results.filter((r) => r.key === step.key)}
          progress={progress}
          onAnswer={(i, ok, given) => record(step.key, i, ok, given)}
          onDone={next}
          onBack={() => go(state.step - 1)}
          onReport={() => setReporting(true)}
          reportSheet={reporting && <ReportSheet packId={pack.id} onClose={() => setReporting(false)} />}
        />
      );
    case "cloze":
      label = "4 · 빈칸";
      body = (
        <>
          <h1 className={lesson.prompt}>빈칸을 떠올리고 눌러서 확인해요</h1>
          <p className={styles.sub}>헷갈린 문장은 &lsquo;헷갈려요&rsquo;를 눌러 두면 회독 때 먼저 나와요.</p>
          <div className={styles.lines}>
            {pack.lines.map((l, i) => (
              <div key={i} className={styles.clozeLine} data-marked={state.marked.includes(i) || undefined}>
                <Cloze cloze={l.cloze} />
                <button
                  type="button"
                  className={styles.mark}
                  aria-pressed={state.marked.includes(i)}
                  onClick={() => update({ marked: state.marked.includes(i) ? state.marked.filter((x) => x !== i) : [...state.marked, i] })}
                >
                  {state.marked.includes(i) ? "헷갈림 ✓" : "헷갈려요"}
                </button>
              </div>
            ))}
          </div>
        </>
      );
      break;
    case "drill": {
      const miss = (line: number) =>
        setState((st) => {
          if (st.marked.includes(line)) return st;
          const merged = { ...st, marked: [...st.marked, line] };
          save(pack.id, merged);
          return merged;
        });
      const done = (score: DrillScore) => {
        update({ drills: { ...state.drills, [step.drill]: score } });
        next();
      };
      const Drill = { type: TypeCloze, order: OrderDrill, scramble: ScrambleDrill, restore: RestoreDrill, memorize: MemorizeDrill }[step.drill as Exclude<DrillKind, "vocab">];
      return (
        <div className={lesson.screen}>
          <Header progress={progress} onBack={() => go(state.step - 1)} onReport={() => setReporting(true)} />
          {step.drill === "vocab" ? <VocabDrill keys={pack.keys} onDone={done} /> : <Drill key={step.drill} lines={pack.lines} onMiss={miss} onDone={done} />}
          {reporting && <ReportSheet packId={pack.id} onClose={() => setReporting(false)} />}
        </div>
      );
    }
    case "explain":
      return (
        <Explain
          key={step.index}
          index={step.index}
          total={pack.explain.length}
          prompt={pack.explain[step.index].prompt}
          points={pack.explain[step.index].points}
          lines={pack.lines}
          progress={progress}
          onDone={next}
          onBack={() => go(state.step - 1)}
        />
      );
    case "reread":
      label = "10 · 개념 복습 (회독)";
      body = <Reread lines={pack.lines} marked={state.marked} english={pack.subject === "english"} />;
      break;
    case "deepCards":
      label = "11 · 내신 심화";
      body = (
        <>
          <h1 className={lesson.prompt}>선생님들이 내는 방식</h1>
          <div className={styles.card}>
            <b className={styles.cardTitle}>🎯 자주 나오는 출제 유형</b>
            <ul className={styles.examples}>
              {pack.deep.patterns.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </div>
          <div className={styles.card}>
            <b className={styles.cardTitle}>⚠️ 함정</b>
            <ul className={styles.examples}>
              {pack.deep.traps.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </div>
          <div className={styles.card}>
            <b className={styles.cardTitle}>📌 꿀팁·공식</b>
            <ul className={styles.examples}>
              {pack.deep.tips.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </div>
        </>
      );
      break;
    case "wrongs": {
      label = "12 · 오답 노트";
      if (retry) {
        return (
          <Quiz
            lines={pack.lines}
            key="wrongs-retry"
            title="12 · 오답 다시 풀기"
            questions={retry.map((r) => questionsOf(r.key)[r.i])}
            answered={[]}
            progress={progress}
            onAnswer={(j, ok, given) => record(retry[j].key, retry[j].i, ok, given)}
            onDone={() => setRetry(null)}
            onBack={() => setRetry(null)}
            onReport={() => setReporting(true)}
            reportSheet={reporting && <ReportSheet packId={pack.id} onClose={() => setReporting(false)} />}
          />
        );
      }
      const list = wrong.map((r) => ({ r, q: questionsOf(r.key)[r.i] })).filter((x) => x.q);
      if (list.length) {
        body = (
          <>
            <h1 className={lesson.prompt}>아직 못 고친 {list.length}문제</h1>
            <p className={styles.sub}>정답과 해설을 읽고 아래 &lsquo;다시 풀기&rsquo;로 맞히면 오답 노트에서 빠져요.</p>
            {list.map(({ r, q }) => (
              <div key={`${r.key}-${r.i}`} className={styles.card}>
                <span className={styles.tag}>{QUIZ_LABEL[r.key] ?? partLabel(r.key)}</span>
                <p className={styles.pre}>{q.prompt}</p>
                <p>
                  <span className={styles.my}>내 답: {r.given || "—"}</span>
                  <br />
                  <b>정답: {answerText(q)}</b>
                </p>
                {q.type !== "essay" && <p className={styles.sub}>{q.explanation}</p>}
              </div>
            ))}
          </>
        );
        footer = (
          <>
            <Button variant="primary" onClick={() => setRetry(list.map((x) => x.r))}>
              {list.length}문제 다시 풀기
            </Button>
            <Button variant="ghost" onClick={next}>
              나중에 할게요
            </Button>
          </>
        );
      } else {
        body = (
          <div className={styles.callout}>
            <b>못 고친 오답이 없어요 🎉</b>
            <span>그래도 헷갈렸던 문장은 회독 때 다시 나와요.</span>
          </div>
        );
      }
      break;
    }
    case "report": {
      label = "13 · 오늘 기록";
      const by = (key: QuizKey) => {
        const rs = state.results.filter((r) => r.key === key);
        return { n: rs.length, ok: rs.filter((r) => r.ok).length };
      };
      const all = state.results.filter((r) => r.key !== "wrongs");
      const right = all.filter((r) => r.ok).length;
      const minutes = state.started && state.ended ? Math.max(1, Math.round((state.ended - state.started) / 60000)) : 0;
      body = (
        <>
          <h1 className={lesson.prompt}>오늘을 숫자로</h1>
          <div className={styles.stats}>
            <div>
              <b>{all.length ? Math.round((right / all.length) * 100) : 0}%</b>
              <span>
                정답률 ({right}/{all.length})
              </span>
            </div>
            <div>
              <b>{minutes}분</b>
              <span>공부 시간</span>
            </div>
            <div>
              <b>{pack.lines.length}</b>
              <span>공부한 문장</span>
            </div>
            <div>
              <b>{state.marked.length}</b>
              <span>헷갈린 문장</span>
            </div>
          </div>
          <div className={styles.card}>
            <b className={styles.cardTitle}>단계별 정답</b>
            <table className={styles.table}>
              <tbody>
                {(
                  [
                    ["type", "빈칸 직접 쓰기"],
                    ["order", "순서 배열"],
                    ["scramble", "단어 배열 영작"],
                    ["restore", "해석 보고 영어로"],
                    ["vocab", "단어 철자 쓰기"],
                    ["memorize", "본문암기 5단계"],
                  ] as const
                )
                  .filter(([k]) => state.drills?.[k])
                  .map(([k, t]) => (
                    <tr key={k}>
                      <td>4 · {t}</td>
                      <td>
                        {state.drills![k]!.ok}/{state.drills![k]!.n}
                      </td>
                    </tr>
                  ))}
                {(Object.keys(QUIZ_LABEL) as Exclude<QuizKey, "wrongs">[]).map((k) => (
                  <tr key={k}>
                    <td>{QUIZ_LABEL[k]}</td>
                    <td>
                      {by(k).ok}/{by(k).n}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      );
      break;
    }
    case "wrap":
      label = "14 · 마무리";
      return <Wrap pack={pack} progress={progress} onDone={finish} onBack={() => go(state.step - 1)} />;
  }

  return (
    <div className={lesson.screen} ref={top}>
      <Header progress={progress} onBack={() => (state.step ? go(state.step - 1) : router.push("/study"))} onReport={() => setReporting(true)} />
      <main className={lesson.body}>
        <p className={lesson.kind}>
          <span>{label}</span>
          <span className={lesson.chip}>{pack.title.split(" ")[0]}</span>
        </p>
        <div className={styles.stack}>{body}</div>
      </main>
      <footer className={lesson.footer}>{footer}</footer>
      {reporting && <ReportSheet packId={pack.id} onClose={() => setReporting(false)} />}
    </div>
  );
}

function Header({ progress, onBack, onReport }: { progress: number; onBack: () => void; onReport: () => void }) {
  const ask = useAsk();
  return (
    <header className={lesson.head}>
      <button type="button" className={lesson.close} aria-label="이전 단계" onClick={onBack}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" d="M15 5l-7 7 7 7" />
        </svg>
      </button>
      <div className={lesson.barWrap}>
        <div className={lesson.bar} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} aria-label="오늘 진행">
          <i style={{ width: `${progress}%` }} />
        </div>
      </div>
      {ask && (
        <button type="button" className={`${styles.flag} ${styles.askButton}`} onClick={ask.open}>
          💬 질문
        </button>
      )}
      <button type="button" className={styles.flag} onClick={onReport}>
        범위?
      </button>
    </header>
  );
}

function LineCard({ line }: { line: PackLine }) {
  return (
    <article className={styles.line}>
      {line.heading && <span className={styles.heading}>{line.heading}</span>}
      <p className={styles.text}>{line.text}</p>
      <p className={styles.meaning}>{line.meaning}</p>
      {!!line.notes?.length && (
        <ul className={styles.notes}>
          {line.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
      {!!line.exam?.length && (
        <div className={styles.examTags}>
          {line.exam.map((e) => (
            <span key={e}>{e}</span>
          ))}
        </div>
      )}
    </article>
  );
}

function Cloze({ cloze, hide = () => true }: { cloze: string; hide?: (n: number) => boolean }) {
  const [open, setOpen] = useState<Set<number>>(new Set());
  let n = -1;
  return (
    <p className={styles.cloze}>
      {clozeParts(cloze).map((p, i) => {
        if (!p.blank) return <span key={i}>{p.text}</span>;
        n++;
        const k = n;
        if (!hide(k)) return <b key={i}>{p.text}</b>;
        return (
          <button key={i} type="button" className={styles.blank} data-open={open.has(k) || undefined} onClick={() => setOpen((s) => new Set(s).add(k))} aria-label={open.has(k) ? p.text : "빈칸, 눌러서 확인"}>
            {open.has(k) ? p.text : " ".repeat(Math.min(6, Math.max(2, Math.ceil(p.text.length / 2))))}
          </button>
        );
      })}
    </p>
  );
}

/** 회독: 1회독 읽기 → 2회독 빈칸 일부(헷갈린 문장은 전부) → 3회독 빈칸 전부 → 백지(영어: 해석 보고 영어 문장 떠올리기). */
function Reread({ lines, marked, english }: { lines: PackLine[]; marked: number[]; english: boolean }) {
  const [level, setLevel] = useState(1);
  const levels = ["1회독 읽기", "2회독 빈칸 일부", "3회독 빈칸 전부", english ? "백지: 해석 보고 영어로" : "백지: 떠올려 쓰기"];
  const order = [...marked, ...lines.map((_, i) => i).filter((i) => !marked.includes(i))];
  return (
    <>
      <h1 className={lesson.prompt}>오늘 범위를 회독해요</h1>
      <div className={styles.tabs} role="group" aria-label="회독 단계">
        {levels.map((l, i) => (
          <button key={l} type="button" aria-pressed={level === i + 1} onClick={() => setLevel(i + 1)}>
            {l}
          </button>
        ))}
      </div>
      <p className={styles.sub}>헷갈린 문장이 맨 앞에 와요. 3일 뒤·1주 뒤에 다시 회독하면 오래 가요.</p>
      <div className={styles.lines} key={level}>
        {order.map((i) => {
          const l = lines[i];
          if (level === 1)
            return (
              <div key={i} className={styles.clozeLine}>
                <p className={styles.text}>{l.text}</p>
                <p className={styles.meaning}>{l.meaning}</p>
              </div>
            );
          if (level === 4) return <Recall key={i} line={l} english={english} />;
          return (
            <div key={i} className={styles.clozeLine} data-marked={marked.includes(i) || undefined}>
              <Cloze cloze={l.cloze} hide={level === 3 || marked.includes(i) ? () => true : (k) => k % 3 === 0} />
            </div>
          );
        })}
      </div>
    </>
  );
}

function Recall({ line, english }: { line: PackLine; english: boolean }) {
  const [shown, setShown] = useState(false);
  return (
    <div className={styles.clozeLine}>
      <p className={styles.meaning}>{english ? line.meaning : (line.heading ?? line.meaning.slice(0, 40) + "…")}</p>
      {shown ? (
        <p className={styles.text}>{line.text}</p>
      ) : (
        <button type="button" className={styles.reveal} onClick={() => setShown(true)}>
          {english ? "영어로 떠올린 뒤 눌러서 확인" : "떠올려 써 본 뒤 눌러서 확인"}
        </button>
      )}
    </div>
  );
}

type Check = { met: boolean[]; feedback: string } | { failed: true };

async function checkAnswer(prompt: string, points: string[], answer: string, model?: string): Promise<Check> {
  try {
    const res = (await (
      await fetch("/api/study/check", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ prompt, points, answer, model }) })
    ).json()) as { ok: boolean; met?: boolean[]; feedback?: string };
    if (!res.ok || !res.met) return { failed: true };
    return { met: res.met, feedback: res.feedback ?? "" };
  } catch {
    return { failed: true };
  }
}

/** 서술형 설명 → AI가 미흡한 곳 인식 → 보강 1·2·3차 (빠진 곳만, 점점 쉽게), 다시 써 보기. */
function Explain({
  index,
  total,
  prompt,
  points,
  lines,
  progress,
  onDone,
  onBack,
}: {
  index: number;
  total: number;
  prompt: string;
  points: string[];
  lines: PackLine[];
  progress: number;
  onDone: () => void;
  onBack: () => void;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [check, setCheck] = useState<Check | null>(null);
  const [round, setRound] = useState(0); // 보강 차수
  const missing = check && "met" in check ? points.filter((_, i) => !check.met[i]) : [];
  const allGood = check && "met" in check && missing.length === 0;

  async function send() {
    if (!text.trim() || busy) return;
    setBusy(true);
    setCheck(await checkAnswer(prompt, points, text));
    setBusy(false);
  }

  return (
    <div className={lesson.screen}>
      <Header progress={progress} onBack={onBack} onReport={() => {}} />
      <main className={lesson.body}>
        <p className={lesson.kind}>
          <span>{round ? `6 · 보강 ${round}차` : `5 · 서술형 설명 (${index + 1}/${total})`}</span>
        </p>
        <div className={styles.stack}>
          <h1 className={lesson.prompt}>{prompt}</h1>
          {round > 0 && (
            <div className={styles.card}>
              <b className={styles.cardTitle}>{round === 1 ? "빠진 곳만 다시" : round === 2 ? "더 쉽게: 이것만 기억해" : "마지막: 그대로 따라 써 봐"}</b>
              <ul className={styles.examples}>
                {(round === 3 ? points : missing).map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
              {round < 3 &&
                missing.flatMap((p) => linesFor(p, lines)).filter((l, i, a) => a.indexOf(l) === i).slice(0, 3).map((l, i) => <LineCard key={i} line={l} />)}
            </div>
          )}
          <textarea className={lesson.textarea} value={text} onChange={(e) => setText(e.target.value)} placeholder="친구한테 설명하듯 써 봐" maxLength={1500} disabled={busy} aria-label="내 설명" />
          {check && "met" in check && (
            <div className={lesson.sayBack} data-good={allGood || undefined}>
              <Mascot mood={allGood ? "cheer" : "think"} size={48} />
              <div>
                <ul className={styles.points}>
                  {points.map((p, i) => (
                    <li key={p} data-met={check.met[i] || undefined}>
                      <b>{check.met[i] ? "✓" : "✕"}</b> {p}
                    </li>
                  ))}
                </ul>
                {check.feedback && <p>{check.feedback}</p>}
              </div>
            </div>
          )}
          {check && "failed" in check && (
            <div className={styles.card}>
              <b className={styles.cardTitle}>지금은 AI 확인이 안 돼요. 이 요소가 다 들어갔는지 직접 확인해 봐</b>
              <ul className={styles.examples}>
                {points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </main>
      <footer className={lesson.footer}>
        {!check ? (
          <>
            <Button variant="primary" onClick={send} disabled={!text.trim()} busy={busy}>
              확인받기
            </Button>
            <button type="button" className={lesson.skip} onClick={onDone}>
              지금은 건너뛸게요
            </button>
          </>
        ) : allGood || "failed" in check || round >= 3 ? (
          <Button variant="primary" onClick={onDone}>
            {allGood ? "완벽해! 다음" : "다음"}
          </Button>
        ) : (
          <>
            <Button
              variant="primary"
              onClick={() => {
                setRound((r) => r + 1);
                setCheck(null);
              }}
            >
              보강 {round + 1}차 보고 다시 써 볼게
            </Button>
            <button type="button" className={lesson.skip} onClick={onDone}>
              다음으로
            </button>
          </>
        )}
      </footer>
    </div>
  );
}

/** One question list: answer → 확인 → right/wrong sheet with the explanation → 계속. Essays are checked against the rubric. */
function Quiz({
  lines,
  title,
  questions,
  answered,
  progress,
  onAnswer,
  onDone,
  onBack,
  onReport,
  reportSheet,
}: {
  lines: PackLine[];
  title: string;
  questions: PackQuestion[];
  answered: Result[];
  progress: number;
  onAnswer: (i: number, ok: boolean, given: string) => void;
  onDone: () => void;
  onBack: () => void;
  onReport: () => void;
  reportSheet: ReactNode;
}) {
  const firstOpen = questions.findIndex((_, i) => !answered.some((r) => r.i === i));
  const [i, setI] = useState(firstOpen < 0 ? questions.length : firstOpen);
  const [picked, setPicked] = useState<number | boolean | null>(null);
  const [essay, setEssay] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; check?: Check } | null>(null);
  const [streak, setStreak] = useState(0);
  const q = questions[i];
  const reason = useMemo(() => (q && q.type !== "essay" ? reasonLine(q, lines) : null), [q, lines]);
  // the 미니 채팅 knows this question (and whether it was already answered, so it doesn't spoil it)
  const ask = useAsk();
  useEffect(() => {
    if (!q) return;
    const right = q.type === "ox" ? (q.answer ? "O" : "X") : q.type === "essay" ? q.model : `${q.answer + 1}번 ${q.choices[q.answer]}`;
    ask?.setTopic(
      [
        `${title} 문제${q.source ? ` (${q.source})` : ""}: ${q.prompt}`,
        q.type === "choice" || q.type === "blank" ? `보기: ${q.choices.map((c, k) => `${k + 1}) ${c}`).join(" / ")}` : "",
        result ? `학생이 이미 풀었음 — ${result.ok ? "맞힘" : "틀림"}. 정답: ${right}` : `학생이 아직 안 풀었음. (정답: ${right} — 학생이 달라고 할 때만 말하기)`,
        q.type !== "essay" ? `해설: ${q.explanation}` : "",
        reason ? `관련 교과서: ${reason.text}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
    );
  }, [q, result, title, reason, ask]);

  if (!q) {
    const right = answered.filter((r) => r.ok).length;
    return (
      <div className={lesson.screen}>
        <Header progress={progress} onBack={onBack} onReport={onReport} />
        <main className={lesson.body}>
          <p className={lesson.kind}>
            <span>{title}</span>
          </p>
          <div className={styles.stack}>
            <h1 className={lesson.prompt}>
              {right}/{questions.length} 맞혔어요
            </h1>
            <p className={styles.sub}>틀린 문제는 오답 노트에 모아 뒀어요.</p>
          </div>
        </main>
        <footer className={lesson.footer}>
          <Button variant="primary" onClick={onDone}>
            다음 단계로
          </Button>
        </footer>
        {reportSheet}
      </div>
    );
  }

  function settle(ok: boolean, given: string, check?: Check) {
    onAnswer(i, ok, given);
    setResult({ ok, check });
    setStreak((s) => (ok ? s + 1 : 0));
    if (ok) playCorrect();
    else playWrong();
  }

  async function submit() {
    if (!q || result) return;
    if (q.type === "essay") {
      if (!essay.trim() || busy) return;
      setBusy(true);
      const check = await checkAnswer(q.prompt, q.rubric.map((r) => r.point), essay, q.model);
      setBusy(false);
      if ("met" in check) {
        const earned = q.rubric.reduce((n, r, k) => n + (check.met[k] ? r.score : 0), 0);
        const total = q.rubric.reduce((n, r) => n + r.score, 0);
        settle(earned >= total * 0.75, essay, check);
      } else setResult({ ok: false, check });
      return;
    }
    if (picked === null) return;
    const ok = q.type === "ox" ? picked === q.answer : picked === q.answer;
    settle(ok, q.type === "ox" ? (picked ? "O" : "X") : (q.choices[picked as number] ?? ""));
  }

  function advance() {
    setI((n) => n + 1);
    setPicked(null);
    setEssay("");
    setResult(null);
  }

  return (
    <div className={lesson.screen}>
      <Header progress={progress} onBack={onBack} onReport={onReport} />
      <main className={lesson.body} key={i}>
        <p className={lesson.kind}>
          <span>{title}</span>
          <span className={lesson.chip}>
            {i + 1}/{questions.length}
            {streak >= 2 ? ` · ${streak}연속!` : ""}
          </span>
        </p>
        <QuestionText prompt={q.prompt} source={q.source} />
        {q.type === "ox" && (
          <div className={styles.oxRow} role="radiogroup" aria-label="O 또는 X">
            {[true, false].map((v) => (
              <button key={String(v)} type="button" role="radio" aria-checked={picked === v} className={styles.oxButton} data-v={v ? "o" : "x"} disabled={!!result} onClick={() => setPicked(v)}>
                {v ? "O" : "X"}
              </button>
            ))}
          </div>
        )}
        {(q.type === "choice" || q.type === "blank") && (
          <div className={styles.options} role="radiogroup" aria-label="보기">
            {q.choices.map((c, k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={picked === k}
                className={styles.option}
                data-state={result ? (k === q.answer ? "right" : picked === k ? "wrong" : undefined) : undefined}
                disabled={!!result}
                onClick={() => setPicked(k)}
              >
                <span className={styles.optionNo}>{q.type === "choice" && q.choices.length > 2 ? CIRCLED[k] ?? k + 1 : k + 1}</span>
                <span className={styles.pre}>{c}</span>
              </button>
            ))}
          </div>
        )}
        {q.type === "essay" && (
          <>
            <textarea className={lesson.textarea} value={essay} onChange={(e) => setEssay(e.target.value)} placeholder="여기에 답을 써요" maxLength={1500} disabled={!!result || busy} aria-label="서술형 답" />
            <p className={styles.sub}>채점 기준: {q.rubric.map((r) => `${r.point} (${r.score}점)`).join(" · ")}</p>
          </>
        )}
      </main>

      {!result ? (
        <footer className={lesson.footer}>
          <Button variant="primary" onClick={submit} disabled={q.type === "essay" ? !essay.trim() : picked === null} busy={busy}>
            {q.type === "essay" ? "채점받기" : "확인"}
          </Button>
          {q.type === "essay" && (
            <button type="button" className={lesson.skip} onClick={() => settle(false, "(건너뜀)")}>
              모르겠어요, 답 볼래요
            </button>
          )}
        </footer>
      ) : (
        <section className={lesson.sheet} data-tone={result.ok ? "right" : "wrong"} aria-live="assertive">
          <div className={lesson.sheetTop}>
            <Mascot mood={result.ok ? "cheer" : "sad"} size={64} />
            <div className={lesson.sheetText}>
              <h2>{result.ok ? "정답!" : q.type === "essay" ? "조금 부족해요" : "아쉬워요"}</h2>
              {!result.ok && q.type !== "essay" && (
                <p>
                  정답: <b>{answerText(q)}</b>
                </p>
              )}
            </div>
          </div>
          {q.type === "essay" ? (
            <>
              {result.check && "met" in result.check && (
                <ul className={styles.points}>
                  {q.rubric.map((r, k) => (
                    <li key={r.point} data-met={(result.check && "met" in result.check && result.check.met[k]) || undefined}>
                      <b>{result.check && "met" in result.check && result.check.met[k] ? "✓" : "✕"}</b> {r.point} ({r.score}점)
                    </li>
                  ))}
                </ul>
              )}
              {result.check && "failed" in result.check && <p className={lesson.explain}>지금은 AI 채점이 안 돼요. 모범 답안과 비교해 봐.</p>}
              <p className={lesson.explain}>
                <b>모범 답안</b>
                <br />
                {q.model}
              </p>
              {result.check && "met" in result.check && result.check.feedback && <p className={lesson.explain}>{result.check.feedback}</p>}
            </>
          ) : (
            <>
              <p className={lesson.explain}>{q.explanation}</p>
              {reason && reason.text !== q.explanation && (
                <div className={styles.reason}>
                  <b>📖 개념 다시 보기{reason.page ? ` · ${reason.page}쪽` : ""}</b>
                  <p>{reason.text}</p>
                  {reason.meaning && <p className={styles.reasonMeaning}>→ {reason.meaning}</p>}
                </div>
              )}
            </>
          )}
          <Button variant="primary" className={lesson.sheetButton} onClick={advance}>
            {result.ok ? "계속" : "알겠어요"}
          </Button>
        </section>
      )}
      {reportSheet}
    </div>
  );
}

/** 마무리: 백지 인출(오늘 외운 것 떠올려 쓰기 → 빠진 것 확인) + 오늘의 명언 + 학습 후기. */
function Wrap({ pack, progress, onDone, onBack }: { pack: Pack; progress: number; onDone: () => void; onBack: () => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [check, setCheck] = useState<Check | null>(null);
  const [review, setReview] = useState(() => {
    try {
      return localStorage.getItem(`pack-review:${pack.id}`) ?? "";
    } catch {
      return "";
    }
  });
  const keys = pack.keys.slice(0, 14);
  const quote = QUOTES[new Date().getDate() % QUOTES.length];

  async function send() {
    if (!text.trim() || busy) return;
    setBusy(true);
    setCheck(await checkAnswer("오늘 배운 것을 백지에 떠올려 써 보기", keys.map((k) => `${k.term}: ${k.meaning}`), text));
    setBusy(false);
  }

  return (
    <div className={lesson.screen}>
      <Header progress={progress} onBack={onBack} onReport={() => {}} />
      <main className={lesson.body}>
        <p className={lesson.kind}>
          <span>14 · 마무리</span>
        </p>
        <div className={styles.stack}>
          <h1 className={lesson.prompt}>안 보고, 오늘 배운 거 다 써 봐</h1>
          <textarea className={lesson.textarea} value={text} onChange={(e) => setText(e.target.value)} placeholder="키워드만 써도 돼요" maxLength={2000} disabled={busy || !!check} aria-label="백지 인출" />
          {!check && (
            <Button variant="ghost" onClick={send} disabled={!text.trim()} busy={busy}>
              빠진 거 확인받기
            </Button>
          )}
          {check && "met" in check && (
            <ul className={styles.points}>
              {keys.map((k, i) => (
                <li key={k.term} data-met={check.met[i] || undefined}>
                  <b>{check.met[i] ? "✓" : "✕"}</b> {k.term} — {k.meaning}
                </li>
              ))}
            </ul>
          )}
          {check && "failed" in check && <p className={styles.sub}>지금은 확인이 안 돼요. 위 &lsquo;꼭 외울 것&rsquo;과 비교해 봐.</p>}
          <div className={styles.quote}>
            <b>오늘의 명언</b>
            {quote}
          </div>
          <label className={styles.cardTitle} htmlFor="review">
            오늘 후기 (선택)
          </label>
          <textarea
            id="review"
            className={lesson.textarea}
            value={review}
            onChange={(e) => {
              setReview(e.target.value);
              try {
                localStorage.setItem(`pack-review:${pack.id}`, e.target.value);
              } catch {}
            }}
            placeholder="뭐가 헷갈렸고, 다음에 뭘 다시 볼지"
            maxLength={500}
          />
        </div>
      </main>
      <footer className={lesson.footer}>
        <Button variant="primary" onClick={onDone}>
          오늘 공부 끝!
        </Button>
      </footer>
    </div>
  );
}

/** "여기 범위 아니에요!" / "나 범위 빠졌어요!" / "내용이 틀렸어요" */
function ReportSheet({ packId, onClose }: { packId: string; onClose: () => void }) {
  const [kind, setKind] = useState<"not_in_range" | "missing" | "wrong" | null>(null);
  const [note, setNote] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "sent" | "setup" | "failed">("idle");

  async function send() {
    if (!kind) return;
    setState("busy");
    try {
      const res = (await (await fetch("/api/study/report", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ packId, kind, note }) })).json()) as {
        ok: boolean;
        reason?: string;
      };
      setState(res.ok ? "sent" : res.reason === "setup" ? "setup" : "failed");
    } catch {
      setState("failed");
    }
  }

  return (
    <div className={lesson.overlay} role="dialog" aria-modal="true" aria-label="범위 신고">
      <div className={lesson.modal}>
        {state === "sent" ? (
          <>
            <h2>전달했어요</h2>
            <p>관리자 패널에 올라가요. 고쳐지면 다음 회독부터 반영돼요.</p>
            <Button variant="primary" onClick={onClose}>
              닫기
            </Button>
          </>
        ) : (
          <>
            <h2>뭐가 문제예요?</h2>
            <div className={lesson.reasons}>
              {(
                [
                  ["not_in_range", "여기 범위 아니에요!"],
                  ["missing", "나 범위 빠졌어요!"],
                  ["wrong", "내용이 틀렸어요"],
                ] as const
              ).map(([k, t]) => (
                <button key={k} type="button" className={lesson.reason} aria-pressed={kind === k} onClick={() => setKind(k)}>
                  {t}
                </button>
              ))}
            </div>
            <textarea className={lesson.textarea} value={note} onChange={(e) => setNote(e.target.value)} placeholder="어디가요? (예: 우리 학교는 Culture Notes 안 해요 / 3과 대화문 빠졌어요)" maxLength={500} aria-label="자세히" />
            {state === "setup" && <p className={styles.sub}>아직 준비 중이에요. 관리자가 SQL 0019를 실행하면 저장돼요.</p>}
            {state === "failed" && <p className={styles.sub}>전달하지 못했어요. 다시 눌러 주세요.</p>}
            <Button variant="primary" onClick={send} disabled={!kind} busy={state === "busy"}>
              보내기
            </Button>
            <button type="button" className={lesson.quit} onClick={onClose}>
              닫기
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/** 오늘 꺼 복습의 ✨ AI 액기스: 오늘 배운 것 중 꼭 외울 것·헷갈리는 것·시험 포인트 (하루 한 번, 기기에 저장). */
function Essence({ id }: { id: string }) {
  type E = { points: string[]; traps: string[]; exam: string[] };
  const [e, setE] = useState<E | null>(() => {
    try {
      const raw = typeof window === "undefined" ? null : localStorage.getItem(`essence:${id}`);
      return raw ? (JSON.parse(raw) as E) : null;
    } catch {
      return null;
    }
  });
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function load() {
    setBusy(true);
    setFailed(false);
    const r = (await (await fetch("/api/plan/essence", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id }) })).json().catch(() => null)) as ({ ok: boolean } & E) | null;
    setBusy(false);
    if (!r?.ok) return setFailed(true);
    const got = { points: r.points, traps: r.traps, exam: r.exam };
    setE(got);
    try {
      localStorage.setItem(`essence:${id}`, JSON.stringify(got));
    } catch {}
  }
  if (!e)
    return (
      <button type="button" className={styles.essenceButton} onClick={load} disabled={busy}>
        {busy ? "✨ AI가 오늘 배운 걸 액기스로 뽑는 중…" : failed ? "다시 시도 — ✨ AI 액기스 정리 보기" : "✨ AI 액기스 정리 보기 (오늘 배운 것만)"}
      </button>
    );
  return (
    <div className={styles.card}>
      <b className={styles.cardTitle}>✨ 오늘의 액기스</b>
      <ul className={styles.examples}>
        {e.points.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
      {e.traps.length > 0 && (
        <>
          <b className={styles.cardTitle}>⚠️ 헷갈리는 것</b>
          <ul className={styles.examples}>
            {e.traps.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </>
      )}
      {e.exam.length > 0 && (
        <>
          <b className={styles.cardTitle}>📝 시험엔 이렇게</b>
          <ul className={styles.examples}>
            {e.exam.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
