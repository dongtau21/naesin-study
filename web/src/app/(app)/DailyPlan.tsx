"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { PushLink } from "@/components/PushLink";
import type { PackSubject } from "@/lib/packs";
import { forecast, LEVELS, OPEN_PLAN, levelOf, minutesText, PER_DAY_MAX, PER_DAY_MIN, pickToday, queues, shortDate, spacedDue, type PlanPrefs, type PlanStone } from "@/lib/plan";
import { packKey, readProgress } from "@/lib/packSteps";
import type { PackSummary } from "@/lib/server/packs";
import type { ProjectSummary } from "@/lib/server/projects";
import { SUBJECTS, studyDate } from "@/lib/setup";
import styles from "./plan.module.css";

export { OPEN_PLAN };

const DAY_KEY = "plan-day";
const WEIGHTS = [
  { v: 0, name: "빼기" },
  { v: 1, name: "보통" },
  { v: 2, name: "많이" },
  { v: 3, name: "집중" },
];
type Day = { date: string; sig: string; keys: string[]; extra: string[] };
const sigOf = (p: PlanPrefs) => JSON.stringify([p.perDay, p.weights]);
const keyOf = (s: { packId: string; k: number }) => `${s.packId}#${s.k}`;
const color = (s: string) => SUBJECTS.find((x) => x.id === s)?.color ?? "#777";
const subjectName = (s: string) => SUBJECTS.find((x) => x.id === s)?.name ?? s;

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
      const raw = JSON.parse(localStorage.getItem(packKey(p.id)) ?? "null") as { doneAt?: Record<string, string> } | null;
      if (raw?.doneAt) out[p.id] = raw.doneAt;
    } catch {}
  }
  return out;
}

/**
 * 홈 맨 위 "오늘 할 돌": 하루 분량(막대기)만큼 여러 과목에서 골고루, 그날 처음 정한 목록을 고정.
 * 🔁 기억 지키기(1·3·7·14일) → 오늘 돌 → ⭐ AI가 넣어 준 보너스. 다 끝내면 내일 꺼 미리 하기 / 오늘 꺼 복습하기.
 */
export function TodayPlan({ packs, isDone, ready, projects, plan, examDate }: { packs: PackSummary[]; isDone: (packId: string, k: number) => boolean; ready: boolean; projects: ProjectSummary[]; plan: PlanPrefs | null; examDate: string | null }) {
  const [today, setToday] = useState<string | null>(null);
  const [day, setDay] = useState<Day | null>(null);
  const [sheet, setSheet] = useState(false);
  const [saved, setSaved] = useState<PlanPrefs | null>(plan);
  const [spaced, setSpaced] = useState<"none" | "due" | "done">("none");
  const active = saved ?? plan;

  useEffect(() => {
    const open = () => setSheet(true);
    window.addEventListener(OPEN_PLAN, open);
    return () => window.removeEventListener(OPEN_PLAN, open);
  }, []);

  const q = useMemo(() => queues(packs, isDone), [packs, isDone]);
  const remaining = Object.values(q).reduce((n, l) => n + (l?.length ?? 0), 0);
  const total = packs.reduce((n, p) => n + p.stages.length, 0);

  // 그날 처음 계산한 목록을 고정 (설정이 바뀌면 다시)
  useEffect(() => {
    if (!ready || !active) return;
    const t = setTimeout(() => {
      const d = studyDate(new Date());
      setToday(d);
      const saved = readDay();
      if (saved && saved.date === d && saved.sig === sigOf(active)) setDay(saved);
      else {
        const fresh = { date: d, sig: sigOf(active), keys: pickToday(q, active).map(keyOf), extra: [] };
        writeDay(fresh);
        setDay(fresh);
      }
      const due = spacedDue(doneAtMap(packs), d).length > 0 || Object.keys(doneAtMap(packs)).length > 0;
      setSpaced(!due ? "none" : readProgress(`r-spaced-${d}`)?.done ? "done" : "due");
    }, 0);
    return () => clearTimeout(t);
    // q changes as stones get done; the list for the day stays fixed on purpose
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, active, packs]);

  const byKey = useMemo(() => {
    const m = new Map<string, PlanStone>();
    for (const p of packs) p.stages.forEach((s, k) => m.set(`${p.id}#${k}`, { packId: p.id, title: p.title, subject: p.subject, k, name: s.name, key: s.key }));
    return m;
  }, [packs]);

  if (!active)
    return (
      <>
        <button type="button" className={styles.start} onClick={() => setSheet(true)}>
          <span className={styles.startBadge}>NEW</span>
          <b>📅 이제부터 매일 커리큘럼을 짜 드려요</b>
          <span>하루에 몇 돌씩 할지 정하면, 오늘 할 돌·1회독 끝나는 날·회독 계획까지 바로 계산돼요.</span>
          <em>하루 분량 정하기 →</em>
        </button>
        {sheet && <PlanSheet plan={null} packs={packs} q={q} remaining={remaining} total={total} examDate={examDate} onClose={() => setSheet(false)} onSaved={(p) => (setSaved(p), setSheet(false))} />}
      </>
    );

  const stones = (day?.keys ?? []).map((k) => byKey.get(k)).filter((s): s is PlanStone => !!s);
  const extra = (day?.extra ?? []).map((k) => byKey.get(k)).filter((s): s is PlanStone => !!s);
  const doneCount = stones.filter((s) => isDone(s.packId, s.k)).length;
  const allDone = stones.length > 0 && doneCount === stones.length;
  const bonus = projects.filter((p) => p.created === today && !readProgress(p.id)?.done);
  const f = today ? forecast(remaining, total, active.perDay, today, examDate) : null;

  function moreForTomorrow() {
    if (!day) return;
    const taken = new Set([...day.keys, ...day.extra]);
    const rest: typeof q = {};
    for (const [s, list] of Object.entries(q)) rest[s as PackSubject] = list!.filter((x) => !taken.has(keyOf(x)));
    const next = { ...day, extra: [...day.extra, ...pickToday(rest, active!).map(keyOf)] };
    writeDay(next);
    setDay(next);
  }

  return (
    <section className={styles.card} aria-label="오늘 할 돌">
      <header className={styles.head}>
        <b>📅 오늘 할 돌</b>
        <span className={styles.count}>
          {doneCount}/{stones.length}
        </span>
        <button type="button" className={styles.amount} onClick={() => setSheet(true)}>
          하루 {active.perDay}돌 · {levelOf(active.perDay)} ▾
        </button>
      </header>
      <div className={styles.meter} aria-hidden="true">
        <i style={{ width: `${stones.length ? (doneCount / stones.length) * 100 : 0}%` }} />
      </div>
      {f && (
        <p className={styles.forecast} data-late={f.late || undefined}>
          {remaining === 0 ? "1회독 끝! 이제 회독·실전 단계예요" : `1회독 끝 ${shortDate(f.r1End)} 예상`}
          {f.daysLeft !== null ? ` · 시험 D-${f.daysLeft}` : ""}
          {f.late ? ` · ⚠️ 늦어요, 하루 ${f.need}돌 필요` : f.tight ? " · 조금 빠듯해요" : ""}
        </p>
      )}

      <ol className={styles.list}>
        {spaced !== "none" && today && (
          <li data-done={spaced === "done" || undefined} style={{ "--c": "#ce82ff" } as CSSProperties}>
            <PushLink href={`/study/r-spaced-${today}`}>
              <i aria-hidden="true">{spaced === "done" ? "✓" : "🔁"}</i>
              <span>
                <b>기억 지키기</b>
                <small>1·3·7·14일 전에 배운 개념 다시 가리기 · 5분</small>
              </span>
            </PushLink>
          </li>
        )}
        {[...stones, ...extra].map((s, i) => {
          const done = isDone(s.packId, s.k);
          return (
            <li key={keyOf(s)} data-done={done || undefined} data-extra={i >= stones.length || undefined} style={{ "--c": color(s.subject) } as CSSProperties}>
              <PushLink href={`/study/${s.packId}?stage=${s.k}`}>
                <i aria-hidden="true">{done ? "✓" : i >= stones.length ? "→" : ""}</i>
                <span>
                  <b>{s.name}</b>
                  <small>
                    {subjectName(s.subject)} · {s.title}
                  </small>
                </span>
              </PushLink>
            </li>
          );
        })}
        {bonus.map((p) => (
          <li key={p.id} style={{ "--c": "#ffc800" } as CSSProperties}>
            <PushLink href={`/study/${p.id}`}>
              <i aria-hidden="true">⭐</i>
              <span>
                <b>{p.title}</b>
                <small>AI가 넣어 준 보너스 · {p.questions}문제</small>
              </span>
            </PushLink>
          </li>
        ))}
        {stones.length === 0 && <li className={styles.empty}>오늘 할 돌이 없어요. 범위의 돌을 다 끝냈어요! 🎉</li>}
      </ol>

      {allDone && today && (
        <div className={styles.cheer}>
          <b>🎉 오늘 분량 끝! 진짜 잘했어요</b>
          <div>
            <button type="button" onClick={moreForTomorrow}>
              ⏭ 내일 꺼 미리 하기
            </button>
            <PushLink href={`/study/r-today-${today}`}>📚 오늘 꺼 복습 (액기스)</PushLink>
          </div>
        </div>
      )}
      <PushLink href={"/teacher?q=" + encodeURIComponent("오늘은 ")} className={styles.ask}>
        💬 &ldquo;오늘은 적게&rdquo;, &ldquo;한국사 위주로&rdquo; — AI에게 말해도 바뀌어요
      </PushLink>
      {sheet && <PlanSheet plan={active} packs={packs} q={q} remaining={remaining} total={total} examDate={examDate} onClose={() => setSheet(false)} onSaved={(p) => (setSaved(p), setSheet(false))} />}
    </section>
  );
}

const STEPS = (remaining: number, days: number | null) => [
  `남은 돌 ${remaining}개 세는 중…`,
  days !== null ? `시험까지 ${days}일에 나누는 중…` : "하루 분량으로 나누는 중…",
  "과목 비율 맞춰 섞는 중…",
  "1·2·3회독 자리 잡는 중…",
  "기억 지키기(1·3·7·14일) 넣는 중…",
  "완성!",
];

/** 분량 막대기 (레버리지식): 하루 돌 개수·과목 비율 → 1회독 끝·회독·직전 날짜가 바로 바뀜. 저장하면 "계산하는 중" 연출. */
export function PlanSheet({ plan, packs, q, remaining, total, examDate, onClose, onSaved }: { plan: PlanPrefs | null; packs: PackSummary[]; q: ReturnType<typeof queues>; remaining: number; total: number; examDate: string | null; onClose: () => void; onSaved: (p: PlanPrefs) => void }) {
  const [perDay, setPerDay] = useState(plan?.perDay ?? 6);
  const [weights, setWeights] = useState<PlanPrefs["weights"]>(plan?.weights ?? {});
  const [step, setStep] = useState(-1);
  const [failed, setFailed] = useState(false);
  const today = useMemo(() => studyDate(new Date()), []);
  const f = forecast(remaining, total, perDay, today, examDate);
  const subjects = SUBJECTS.filter((s) => packs.some((p) => p.subject === s.id));
  const pct = ((perDay - PER_DAY_MIN) / (PER_DAY_MAX - PER_DAY_MIN)) * 100;
  const level = levelOf(perDay);
  // 지금 막대기·비중이면 오늘 과목마다 몇 돌인지
  const counts: Record<string, number> = {};
  for (const st of pickToday(q, { perDay, weights })) counts[st.subject] = (counts[st.subject] ?? 0) + 1;
  const preview = SUBJECTS.filter((s) => counts[s.id]).map((s) => `${s.name} ${counts[s.id]}`).join(" · ");

  async function save() {
    setFailed(false);
    const steps = STEPS(remaining, f.daysLeft);
    for (let i = 0; i < steps.length; i++) {
      setStep(i);
      await new Promise((r) => setTimeout(r, i === steps.length - 1 ? 700 : 480));
    }
    const next = { perDay, weights };
    const r = (await (await fetch("/api/plan", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(next) })).json().catch(() => null)) as { ok?: boolean } | null;
    if (!r?.ok) {
      setStep(-1);
      return setFailed(true);
    }
    try {
      localStorage.removeItem(DAY_KEY);
    } catch {}
    onSaved(next);
  }

  return (
    <div className={styles.backdrop} role="dialog" aria-modal="true" aria-label="하루 분량 정하기" onClick={(e) => e.target === e.currentTarget && step < 0 && onClose()}>
      <div className={styles.sheet}>
        {step >= 0 ? (
          <div className={styles.computing} aria-live="polite">
            <span className={styles.spinner} aria-hidden="true" />
            <b>AI가 앞으로의 학습 계획 계산하는 중..!</b>
            <ul>
              {STEPS(remaining, f.daysLeft).map((s, i) => (
                <li key={s} data-on={i <= step || undefined}>
                  {i < step ? "✓ " : ""}
                  {s}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <>
            <header className={styles.sheetHead}>
              <b>하루에 몇 돌씩 할까요?</b>
              <button type="button" onClick={onClose} aria-label="닫기">
                ✕
              </button>
            </header>
            <div className={styles.big} data-level={level}>
              <b>{perDay}돌</b>
              <span>
                {level} · {minutesText(perDay)}
              </span>
            </div>
            <div className={styles.slider} style={{ "--p": `${pct}%` } as CSSProperties}>
              <input type="range" min={PER_DAY_MIN} max={PER_DAY_MAX} step={1} value={perDay} onChange={(e) => setPerDay(Number(e.target.value))} aria-label="하루 돌 개수" aria-valuetext={`${perDay}돌, ${level}`} />
              <div className={styles.ticks} aria-hidden="true">
                {[2, 5, 8, 12, 16, 20].map((t) => (
                  <span key={t} style={{ left: `${((t - PER_DAY_MIN) / (PER_DAY_MAX - PER_DAY_MIN)) * 100}%` }} data-on={perDay >= t || undefined}>
                    {t}
                  </span>
                ))}
              </div>
              <div className={styles.levels} aria-hidden="true">
                {LEVELS.map((l) => (
                  <span key={l.name} style={{ left: `${((l.from - PER_DAY_MIN) / (PER_DAY_MAX - PER_DAY_MIN)) * 100}%` }} data-on={level === l.name || undefined}>
                    {l.name}
                  </span>
                ))}
              </div>
            </div>

            <ul className={styles.phases}>
              {f.phases.map((p) => (
                <li key={p.name} data-first={p.name === "1회독" || undefined}>
                  <b>
                    {p.name} {shortDate(p.from)}~{shortDate(p.to)}
                    {p.squeezed ? " (줄어듦)" : ""}
                  </b>
                  <small>{p.what}</small>
                </li>
              ))}
              <li>
                <b>매일 🔁 기억 지키기</b>
                <small>1·3·7·14일 전에 배운 개념을 5분씩 다시 가려서 1회독 중에도 안 까먹게</small>
              </li>
            </ul>
            {f.late && (
              <div className={styles.warn}>
                <b>⚠️ 이대로면 1회독이 시험 2주 전({shortDate(f.r1End)})을 넘겨요</b>
                <button type="button" onClick={() => setPerDay(Math.min(PER_DAY_MAX, f.need ?? perDay))}>
                  하루 {Math.min(PER_DAY_MAX, f.need ?? perDay)}돌로 맞추기
                </button>
              </div>
            )}

            <b className={styles.subhead}>과목별 비중</b>
            <p className={styles.hint}>
              오늘 할 돌을 과목에 나눌 때 어디를 더 할지예요. &lsquo;많이·집중&rsquo;은 그 과목 돌이 더 들어가고, &lsquo;빼기&rsquo;는 오늘 목록에서 빠져요.
            </p>
            {preview && <p className={styles.preview}>오늘: {preview}</p>}
            <div className={styles.weights}>
              {subjects.map((s) => (
                <div key={s.id} style={{ "--c": s.color } as CSSProperties}>
                  <span>{s.name}</span>
                  <div role="radiogroup" aria-label={`${s.name} 비율`}>
                    {WEIGHTS.map((w) => (
                      <button key={w.v} type="button" role="radio" aria-checked={(weights[s.id as PackSubject] ?? 1) === w.v} onClick={() => setWeights({ ...weights, [s.id]: w.v })}>
                        {w.name}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <details className={styles.how}>
              <summary>어떻게 돌아가요?</summary>
              <ul>
                <li>매일 홈 맨 위에 &lsquo;오늘 할 돌&rsquo;이 깔려요. 여러 과목을 조금씩, 단원 순서대로.</li>
                <li>못 한 날은 남은 날에 다시 나눠요. 하루치가 조금 늘고 1회독 끝 날짜가 바로 보여요.</li>
                <li>다 끝내면 ⏭ 내일 꺼 미리 하기, 📚 오늘 꺼 복습(오늘 배운 핵심 문장 + 틀린 것 + ✨ AI 액기스).</li>
                <li>AI 탭에 &ldquo;오늘은 적게&rdquo;, &ldquo;한국사 위주로&rdquo;, &ldquo;어려운 문제 더&rdquo;라고 하면 계획·오늘 돌이 바뀌어요 (⭐ 보너스로 들어가요).</li>
                <li>1회독 → 2회독(빈칸·오답·헷갈린 것) → 3회독(백지·실전 3·심화) → 직전 1주(액기스·모의고사). 쌤 기준은 시험 2~3주 전 1회독 끝.</li>
                <li>언제든 여기(과목 옆 &lsquo;분량&rsquo;)서 다시 바꿀 수 있어요.</li>
              </ul>
            </details>

            {failed && <p className={styles.failed}>저장하지 못했어요. 다시 눌러 주세요.</p>}
            <button type="button" className={styles.save} onClick={save}>
              이대로 할게요
            </button>
          </>
        )}
      </div>
    </div>
  );
}
