"use client";

import { useEffect, useState, type CSSProperties } from "react";
import type { Scores } from "@/lib/admission";
import styles from "./admission.module.css";

type Result = {
  fields: { name: string; fit: number; why: string }[];
  scores: { name: string; score: number; note: string }[];
  strengths: string[];
  gaps: string[];
  next: string[];
  books: string[];
  plans: { type: string; level: string; why: string }[];
  summary: string;
};

const HELPERS = ["동아리: ", "세특: ", "봉사: ", "독서: ", "수상: ", "진로활동: ", "자율활동: "];
const DREAMS = ["수학 선생님", "의사", "컴퓨터 공학자", "간호사", "경찰", "디자이너", "아직 모르겠어요"];
const SCORE_COLOR = ["#ff4b4b", "#ff9600", "#ffc800", "#1cb0f6", "#58cc02"];
const LEVEL_COLOR: Record<string, string> = { 추천: "#58cc02", 가능: "#1cb0f6", 비추천: "#afafaf" };
const STEPS = ["활동 읽는 중", "계열 맞춰 보는 중", "역량 점수 매기는 중", "다음 할 일 고르는 중"];

/**
 * 수시 진단 (바이브온 생기부ON·학종경쟁력진단식): 진로 희망 + 내 활동(동아리·세특·봉사·독서…) + 내신 →
 * 추천 계열(맞는 정도 %) · 학업/진로/공동체 역량 점수 · 강점·보완점 · 이번 학기 할 일 · 추천 도서 · 유리한 전형.
 * 적은 내용은 계정에 저장 (다음에 그대로).
 */
export function SusiCheck({ scores, average, onChange }: { scores: Scores; average: number | null; onChange: (s: Scores) => void }) {
  const [dream, setDream] = useState(scores.profile?.dream ?? "");
  const [acts, setActs] = useState(scores.profile?.acts ?? "");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => setStep((s) => Math.min(STEPS.length - 1, s + 1)), 3000);
    return () => clearInterval(t);
  }, [busy]);

  async function run() {
    if (!dream.trim() && !acts.trim()) return setError("진로 희망이나 활동을 하나라도 적어요");
    onChange({ ...scores, profile: { dream: dream.trim(), acts: acts.trim() } });
    setBusy(true);
    setStep(0);
    setError(null);
    try {
      const r = (await (await fetch("/api/admission", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "susi", dream, acts, average }) })).json()) as { ok: boolean } & Result;
      if (r.ok) setResult(r);
      else setError("AI가 바빠요. 잠시 뒤 다시 눌러 주세요.");
    } catch {
      setError("인터넷이 끊겼어요. 다시 눌러 주세요.");
    }
    setBusy(false);
  }

  return (
    <div className={styles.panel}>
      <section className={styles.searchCard}>
        <b className={styles.searchTitle}>내 진로 희망</b>
        <input value={dream} onChange={(e) => setDream(e.target.value.slice(0, 200))} placeholder="예: 수학 선생님, 아직 모르겠어요" aria-label="진로 희망" />
        <div className={styles.quick}>
          {DREAMS.map((d) => (
            <button key={d} type="button" onClick={() => setDream(d)}>
              {d}
            </button>
          ))}
        </div>
        <b className={styles.searchTitle}>내 활동 (생기부에 들어갈 것)</b>
        <textarea
          value={acts}
          onChange={(e) => setActs(e.target.value.slice(0, 2000))}
          rows={6}
          placeholder={"예)\n동아리: 수학 탐구반, 피보나치 수열 발표\n세특: 통합과학 산화·환원 실험 보고서\n봉사: 지역아동센터 멘토링 20시간\n독서: 이상한 수학책"}
          aria-label="내 활동"
        />
        <div className={styles.quick}>
          {HELPERS.map((h) => (
            <button key={h} type="button" onClick={() => setActs((a) => `${a}${a && !a.endsWith("\n") ? "\n" : ""}${h}`)}>
              + {h.replace(": ", "")}
            </button>
          ))}
        </div>
        <p className={styles.hint}>내신 평균 {average ?? "모름"} (내신 계산기에서) · 적은 건 내 계정에만 저장돼요</p>
        <button type="button" className={styles.go} onClick={run} disabled={busy}>
          🧭 수시 경쟁력 진단하기
        </button>
      </section>

      {busy && (
        <div className={styles.working} aria-live="polite">
          <span className={styles.spinner} aria-hidden="true" />
          <ul>
            {STEPS.map((s, i) => (
              <li key={s} data-on={i === step || undefined} data-done={i < step || undefined}>
                {i < step ? "✓ " : ""}
                {s}
                {i === step ? "…" : ""}
              </li>
            ))}
          </ul>
        </div>
      )}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}

      {result && (
        <>
          <section className={styles.resultHead}>
            <b>진단 결과</b>
            <p>{result.summary}</p>
          </section>

          <section className={styles.card}>
            <div className={styles.cardHead}>
              <b>역량 점수</b>
              <span>학생부종합 평가 3요소</span>
            </div>
            <div className={styles.meters}>
              {result.scores.map((s) => (
                <div key={s.name} className={styles.meter} style={{ "--c": SCORE_COLOR[Math.min(4, Math.floor(s.score / 20))] } as CSSProperties}>
                  <div>
                    <b>{s.name}</b>
                    <em>{s.score}</em>
                  </div>
                  <i aria-hidden="true">
                    <i style={{ width: `${s.score}%` }} />
                  </i>
                  <small>{s.note}</small>
                </div>
              ))}
            </div>
          </section>

          <section className={styles.card}>
            <div className={styles.cardHead}>
              <b>어울리는 계열</b>
            </div>
            <ol className={styles.fields}>
              {result.fields.map((f, k) => (
                <li key={f.name}>
                  <em>{k + 1}</em>
                  <div>
                    <b>
                      {f.name} <span>{f.fit}%</span>
                    </b>
                    <i aria-hidden="true">
                      <i style={{ width: `${f.fit}%` }} />
                    </i>
                    <small>{f.why}</small>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <div className={styles.twoCol}>
            <section className={styles.card} data-tone="good">
              <div className={styles.cardHead}>
                <b>👍 강점</b>
              </div>
              <ul className={styles.bullets}>
                {result.strengths.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </section>
            <section className={styles.card} data-tone="warn">
              <div className={styles.cardHead}>
                <b>🛠 보완할 점</b>
              </div>
              <ul className={styles.bullets}>
                {result.gaps.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </section>
          </div>

          <section className={styles.card}>
            <div className={styles.cardHead}>
              <b>✅ 이번 학기 할 일</b>
            </div>
            <ul className={styles.checks}>
              {result.next.map((t) => (
                <li key={t}>
                  <label>
                    <input type="checkbox" />
                    <span>{t}</span>
                  </label>
                </li>
              ))}
            </ul>
          </section>

          {result.plans.length > 0 && (
            <section className={styles.card}>
              <div className={styles.cardHead}>
                <b>🎯 유리한 전형</b>
              </div>
              <ul className={styles.plans}>
                {result.plans.map((p) => (
                  <li key={p.type}>
                    <em style={{ background: LEVEL_COLOR[p.level] ?? "#1cb0f6" }}>{p.level}</em>
                    <div>
                      <b>{p.type}</b>
                      <small>{p.why}</small>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {result.books.length > 0 && (
            <section className={styles.card}>
              <div className={styles.cardHead}>
                <b>📚 추천 도서</b>
              </div>
              <ul className={styles.bullets}>
                {result.books.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
