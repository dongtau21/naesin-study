"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { PushLink } from "@/components/PushLink";
import { ScoreImport } from "@/components/ScoreImport";
import { DEFAULT_WEIGHTS, EMPTY_SCORES, neededFinal, semesterOf, type MidScore, type Scores } from "@/lib/admission";
import { DEFAULT_PLAN, PER_SUBJECT_MAX, type PlanPrefs } from "@/lib/plan";
import type { PackSubject } from "@/lib/packs";
import { SUBJECTS } from "@/lib/setup";
import styles from "./records.module.css";

const toNum = (v: string) => (v.trim() === "" ? undefined : Math.max(0, Math.min(100, Number(v))));

/**
 * 기록 B · 성적: 중간고사 점수(+ 학교 평균·표준편차·수행) → 기말 목표 등급까지 기말에 몇 점 필요한지,
 * 많이 필요한 과목은 하루 돌 +1을 권하고 '이걸로 분량 맞추기' 한 번(되돌리기 가능). 내신 계산기·대학 찾기로 이어짐.
 */
export function ScoreTab({ plan }: { plan: PlanPrefs | null }) {
  const [scores, setScores] = useState<Scores | null>(null);
  const [applied, setApplied] = useState<PlanPrefs | null>(null);
  const [current, setCurrent] = useState<PlanPrefs>(plan ?? DEFAULT_PLAN);
  const [msg, setMsg] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    let live = true;
    fetch("/api/scores", { cache: "no-store" })
      .then((r) => r.json())
      .then((r: { scores?: Scores | null }) => live && setScores(r?.scores ?? EMPTY_SCORES))
      .catch(() => live && setScores(EMPTY_SCORES));
    return () => {
      live = false;
    };
  }, []);

  function save(next: Scores) {
    setScores(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      void fetch("/api/scores", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(next) }).catch(() => {});
    }, 900);
  }

  if (!scores) return <p className={styles.subjectNote}>성적 불러오는 중…</p>;

  const midOf = (id: string): MidScore => scores.mid.find((m) => m.subject === id) ?? { subject: id };
  const setMid = (m: MidScore) => save({ ...scores, mid: [...scores.mid.filter((x) => x.subject !== m.subject), m] });
  const w = scores.weights ?? DEFAULT_WEIGHTS;

  const results = SUBJECTS.map((s) => {
    const m = midOf(s.id);
    return { s, m, sem: semesterOf(m, w), need: typeof m.mid === "number" ? neededFinal({ mid: m.mid, perf: m.perf, mean: m.mean, sd: m.sd, target: scores.target, weights: w }) : null };
  });
  // 기말에 90점 넘게 필요하면 하루 +1돌, 70 아래면 그대로
  const suggest = results.map((r) => ({ id: r.s.id as PackSubject, name: r.s.name, plus: r.need?.score !== null && r.need?.score !== undefined && r.need.score >= 85 ? 1 : 0 }));
  const anyPlus = suggest.some((x) => x.plus > 0);

  async function apply() {
    const before = current;
    const per = { ...before.per };
    for (const x of suggest) if (x.plus) per[x.id] = Math.min(PER_SUBJECT_MAX, (per[x.id] ?? 0) + x.plus);
    const next = { ...before, per };
    const ok = await putPlan(next);
    if (ok) {
      setApplied(before);
      setCurrent(next);
      setMsg(`분량을 바꿨어요: ${suggest.filter((x) => x.plus).map((x) => `${x.name} ${per[x.id]}돌`).join(" · ")}`);
    } else setMsg("저장하지 못했어요. 다시 눌러 주세요.");
  }
  async function undo() {
    if (!applied) return;
    if (await putPlan(applied)) {
      setCurrent(applied);
      setApplied(null);
      setMsg("원래 분량으로 되돌렸어요");
    }
  }

  return (
    <div className={styles.scoreTab}>
      <button type="button" className={styles.importBtn} onClick={() => setImporting(true)}>
        <span aria-hidden="true">📸</span>
        <span>
          <b>학교 앱 성적 가져오기</b>
          <small>리로스쿨 · 나이스 캡처로 중간 · 기말 점수 자동 입력</small>
        </span>
      </button>
      {importing && <ScoreImport scores={scores} onApply={save} onClose={() => setImporting(false)} />}
      <section className={styles.scoreCard}>
        <div className={styles.scoreHead}>
          <b>중간고사 점수</b>
          <span>평균·표준편차를 넣으면 등급까지</span>
        </div>
        <div className={styles.midGrid}>
          {results.map(({ s, m }) => (
            <div key={s.id} className={styles.midCol} style={{ "--c": s.color } as CSSProperties}>
              <b>{s.name}</b>
              <input inputMode="decimal" value={m.mid ?? ""} placeholder="점수" aria-label={`${s.name} 중간 점수`} onChange={(e) => setMid({ ...m, mid: toNum(e.target.value) })} />
              <input inputMode="decimal" value={m.mean ?? ""} placeholder="평균" aria-label={`${s.name} 평균`} onChange={(e) => setMid({ ...m, mean: toNum(e.target.value) })} />
              <input inputMode="decimal" value={m.sd ?? ""} placeholder="표준편차" aria-label={`${s.name} 표준편차`} onChange={(e) => setMid({ ...m, sd: toNum(e.target.value) || undefined })} />
              <input inputMode="decimal" value={m.perf ?? ""} placeholder="수행" aria-label={`${s.name} 수행평가 (100점 환산)`} onChange={(e) => setMid({ ...m, perf: toNum(e.target.value) })} />
            </div>
          ))}
        </div>
        <div className={styles.weights}>
          <span>반영 비율</span>
          {(["mid", "final", "perf"] as const).map((k) => (
            <label key={k}>
              {k === "mid" ? "중간" : k === "final" ? "기말" : "수행"}
              <input inputMode="numeric" value={w[k]} onChange={(e) => save({ ...scores, weights: { ...w, [k]: Math.max(0, Math.min(100, Number(e.target.value.replace(/\D/g, "")) || 0)) } })} />%
            </label>
          ))}
        </div>
      </section>

      <section className={styles.scoreCard}>
        <div className={styles.scoreHead}>
          <b>기말 목표</b>
          <div className={styles.targets} role="radiogroup" aria-label="목표 등급">
            {[1, 2, 3].map((g) => (
              <button key={g} type="button" role="radio" aria-checked={scores.target === g} onClick={() => save({ ...scores, target: g })}>
                {g}등급
              </button>
            ))}
          </div>
        </div>
        <ul className={styles.needs}>
          {results.map(({ s, need, sem, m }) => (
            <li key={s.id} style={{ "--c": s.color } as CSSProperties}>
              <b>{s.name}</b>
              {sem ? (
                <span data-tone={sem.grade5 === null ? "green" : sem.grade5 <= scores.target ? "green" : "orange"}>
                  기말 <em>{m.final}점</em> · 학기 {sem.score}점 → {sem.grade5 ? `약 ${sem.grade5}등급` : `성취도 ${sem.ach}`}
                </span>
              ) : !need ? (
                <span className={styles.needMute}>중간 점수를 넣어요</span>
              ) : !need.possible ? (
                <span data-tone="red">기말 100점으로도 어려워요 · 수행 챙기기</span>
              ) : (
                <span data-tone={need.score! >= 85 ? "red" : need.score! >= 70 ? "orange" : "green"}>
                  기말 <em>{need.score}점</em> 필요
                  {need.basis === "achievement" ? " (성취도 A 기준)" : ""}
                  {need.now.grade5 ? ` · 지금 ${need.now.grade5}등급 자리` : ` · 지금 성취도 ${need.now.ach}`}
                  {need.score! >= 85 ? " · 하루 +1돌" : need.score! < 70 ? " · 지금처럼 👍" : ""}
                </span>
              )}
            </li>
          ))}
        </ul>
        <p className={styles.subjectNote}>학기 점수 = 중간 {w.mid}% + 기말 {w.final}% + 수행 {w.perf}%로 보고, 학교 평균·표준편차가 기말에도 같다고 계산해요. 평균·표준편차가 없으면 성취도 A(90점) 기준.</p>
        {anyPlus && !applied && (
          <button type="button" className={styles.applyPlan} onClick={apply}>
            이걸로 분량 맞추기
          </button>
        )}
        {applied && (
          <button type="button" className={styles.undoPlan} onClick={undo}>
            되돌리기
          </button>
        )}
        {msg && (
          <p className={styles.planMsg} role="status">
            {msg}
          </p>
        )}
      </section>

      <div className={styles.links}>
        <PushLink href="/admission?tab=calc" className={styles.linkCard} style={{ "--c": "#3b5bfd" } as CSSProperties}>
          <span>🧮</span>
          <b>내신 계산기</b>
          <small>학기별 평균 · 등급 컷 · 9등급 환산</small>
        </PushLink>
        <PushLink href="/admission?tab=univ" className={styles.linkCard} style={{ "--c": "#1cb0f6" } as CSSProperties}>
          <span>🎓</span>
          <b>대학 찾기</b>
          <small>입결 · 합격 가능성 · 출처</small>
        </PushLink>
        <PushLink href="/admission?tab=susi" className={styles.linkCard} style={{ "--c": "#58cc02" } as CSSProperties}>
          <span>🧭</span>
          <b>수시 진단</b>
          <small>계열 추천 · 역량 점수</small>
        </PushLink>
        <PushLink href="/admission?tab=jeongsi" className={styles.linkCard} style={{ "--c": "#ff9600" } as CSSProperties}>
          <span>📝</span>
          <b>정시 예측</b>
          <small>모의고사 백분위로</small>
        </PushLink>
      </div>
    </div>
  );
}

async function putPlan(p: PlanPrefs): Promise<boolean> {
  try {
    const r = (await (await fetch("/api/plan", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(p) })).json()) as { ok?: boolean };
    return !!r.ok;
  } catch {
    return false;
  }
}
