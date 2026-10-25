"use client";

import { useState, type CSSProperties } from "react";
import { achievementOf, rowGrade, scoreReport, to9, topShare, type ScoreRow, type Scores, type Term } from "@/lib/admission";
import { ScoreImport } from "@/components/ScoreImport";
import { rankFor } from "@/lib/grade";
import ipsi from "./ipsi.module.css";

/** 등급 색 = 판정 스펙트럼 (1등급 안정 초록 → 5등급 위험 빨강) */
const GRADE_COLOR = ["", "#14B89A", "#2F8CFF", "#F2B705", "#FF8A3D", "#F2546B"];
/** 경성고 1학년 2학기 기본 과목 (단위수는 학교마다 달라 고칠 수 있음) */
const PRESET: ScoreRow[] = [
  { subject: "공통국어2", units: 4 },
  { subject: "공통수학2", units: 4 },
  { subject: "공통영어2", units: 4 },
  { subject: "한국사2", units: 3 },
  { subject: "통합사회2", units: 4 },
  { subject: "통합과학2", units: 4 },
];
const TERM_NAMES = ["1학년 1학기", "1학년 2학기", "2학년 1학기", "2학년 2학기", "3학년 1학기"];

const toNum = (v: string) => (v.trim() === "" ? undefined : Number(v));
const round2 = (n: number) => Math.round(n * 100) / 100;

type Mode = "rank" | "grade" | "score";
const modeOf = (r: ScoreRow): Mode => (r.grade && !r.rank ? "grade" : r.score !== undefined && !r.rank ? "score" : "rank");

/**
 * 내 성적 · 내신 계산기 (시안 계산기 A + "제대로 개빡세게", 10-25 모양은 시안 v3: 이대로식 큰 평균 카드 · 진학사식 학기 탭): 학기마다 과목 줄 — 석차/인원 · 등급 · 원점수(평균·표준편차) 셋 중 아는 걸로.
 * 위: 전체 평균(단위수 가중) · 9등급 환산 · 학기 추이 막대 · 교과 묶음(국영수사과 등) 평균.
 * 아래: 수강자 수로 등급 컷 석차 · '이 과목 한 등급 올리면' 효과 순위.
 */
export function GradeCalc({ scores, onChange }: { scores: Scores; onChange: (s: Scores) => void }) {
  const [at, setAt] = useState(scores.terms.length - 1);
  const [students, setStudents] = useState("120");
  const [importing, setImporting] = useState(false);
  const term = scores.terms[Math.min(at, scores.terms.length - 1)];
  const report = scoreReport(scores.terms);
  const termReport = report.byTerm.find((t) => t.id === term.id);

  const setTerm = (t: Term) => onChange({ ...scores, terms: scores.terms.map((x) => (x.id === t.id ? t : x)) });
  const setRow = (i: number, r: ScoreRow) => setTerm({ ...term, rows: term.rows.map((x, k) => (k === i ? r : x)) });
  const addRow = () => setTerm({ ...term, rows: [...term.rows, { subject: "", units: 4 }].slice(0, 20) });
  const removeRow = (i: number) => setTerm({ ...term, rows: term.rows.filter((_, k) => k !== i) });
  const addTerm = () => {
    const n = scores.terms.length;
    if (n >= TERM_NAMES.length) return;
    const id = `t${n + 1}-${Date.now() % 10000}`;
    onChange({ ...scores, terms: [...scores.terms, { id, name: TERM_NAMES[n], rows: [] }] });
    setAt(n);
  };

  // 한 등급 올리면 평균이 얼마나 좋아지나 (전 학기 기준, 효과 큰 순)
  const gains = term.rows
    .map((r, i) => {
      const g = rowGrade(r);
      if (!g || g === 1 || report.all === null) return null;
      const terms = scores.terms.map((t) => (t.id === term.id ? { ...t, rows: t.rows.map((x, k) => (k === i ? { subject: x.subject, units: x.units, grade: g - 1 } : x)) } : t));
      const next = scoreReport(terms).all;
      return next === null ? null : { subject: r.subject || `과목 ${i + 1}`, from: g, delta: round2(report.all - next) };
    })
    .filter((x): x is { subject: string; from: number; delta: number } => !!x && x.delta > 0)
    .sort((a, b) => b.delta - a.delta)
    .slice(0, 3);

  const N = Number(students);
  const maxBar = 5;

  return (
    <>
      <header className={ipsi.edHead}>
        <span className={ipsi.edPill}>✦ 내 성적</span>
        <h2>
          학기마다 넣으면
          <br />
          평균이 바로 나와요
        </h2>
        <p>학교 앱 성적 화면을 올리면 자동으로, 아니면 아래에서 손으로 넣어요.</p>
      </header>
      <button type="button" className={ipsi.importBtn} onClick={() => setImporting(true)}>
        <span aria-hidden="true">📸</span>
        <span>
          <b>학교 앱 성적 가져오기</b>
          <small>리로스쿨 · 나이스 캡처 → 학기 성적 · 중간 · 기말 자동 구분</small>
        </span>
      </button>
      {importing && (
        <ScoreImport
          scores={scores}
          onApply={(next) => {
            onChange(next);
            const last = next.terms.findIndex((t) => !scores.terms.some((x) => x.id === t.id && x.rows === t.rows));
            if (last >= 0) setAt(last);
          }}
          onClose={() => setImporting(false)}
        />
      )}
      <section className={ipsi.grade}>
        <h3>전 학기 평균 (단위수 가중)</h3>
        <div className={`${ipsi.big} ${ipsi.num}`}>
          {report.all ?? "—"}
          <small>{report.all ? `등급 · 9등급제로 치면 약 ${to9(report.all)}` : "아래에 성적을 넣어요"}</small>
        </div>
        <div className={ipsi.gcTrend} aria-label="학기별 평균">
          {report.byTerm.map((t) => (
            <div key={t.id} data-on={t.id === term.id || undefined}>
              <em>{t.avg ?? "—"}</em>
              <i style={{ height: t.avg ? `${((maxBar + 0.5 - t.avg) / maxBar) * 100}%` : "4%" }} />
              <small>{t.name.replace("학년 ", "-").replace("학기", "")}</small>
            </div>
          ))}
        </div>
        <div className={ipsi.gcGroups}>
          {report.byGroup.map((g) => (
            <span key={g.name}>
              {g.name} <b className={ipsi.num}>{g.avg ?? "—"}</b>
            </span>
          ))}
        </div>
      </section>

      <div className={ipsi.jhTabs} role="tablist" aria-label="학기" style={{ overflowX: "auto" }}>
        {scores.terms.map((t, i) => (
          <button key={t.id} type="button" role="tab" aria-selected={i === at} onClick={() => setAt(i)}>
            {t.name}
          </button>
        ))}
        {scores.terms.length < TERM_NAMES.length && (
          <button type="button" data-add onClick={addTerm}>
            + 학기
          </button>
        )}
      </div>

      <section className={ipsi.gcCard}>
        <div className={ipsi.gcHead}>
          <b>{term.name}</b>
          <span>{termReport?.avg ? `평균 ${termReport.avg}등급 · ${termReport.units}단위` : "과목을 넣어요"}</span>
        </div>
        {term.rows.length === 0 && (
          <button type="button" className={ipsi.gcPreset} onClick={() => setTerm({ ...term, rows: PRESET.map((r) => ({ ...r })) })}>
            1학년 기본 과목 한 번에 넣기 (국·수·영·한국사·통합사회·통합과학)
          </button>
        )}
        <ul className={ipsi.gcRows}>
          {term.rows.map((r, i) => {
            const g = rowGrade(r);
            const mode = modeOf(r);
            const top = r.score !== undefined && r.mean !== undefined && r.sd ? topShare(r.score, r.mean, r.sd) : null;
            return (
              <li key={i} className={ipsi.gcRow} style={{ "--c": g ? GRADE_COLOR[g] : "#d1d6db" } as CSSProperties}>
                <div className={ipsi.gcRowTop}>
                  <input className={ipsi.gcSubject} value={r.subject} placeholder="과목" aria-label="과목" onChange={(e) => setRow(i, { ...r, subject: e.target.value.slice(0, 20) })} />
                  <label className={ipsi.gcUnits}>
                    <input inputMode="numeric" value={r.units || ""} aria-label="단위수" onChange={(e) => setRow(i, { ...r, units: Math.min(10, Number(e.target.value) || 0) })} />
                    단위
                  </label>
                  <b className={ipsi.gcPill}>{g ? `${g}등급` : "?"}</b>
                  <button type="button" className={ipsi.gcRemove} aria-label="이 과목 지우기" onClick={() => removeRow(i)}>
                    ✕
                  </button>
                </div>
                <div className={ipsi.gcModes} role="radiogroup" aria-label="무엇으로 계산할까요">
                  {(["rank", "grade", "score"] as Mode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      role="radio"
                      aria-checked={mode === m}
                      onClick={() => setRow(i, m === "rank" ? { subject: r.subject, units: r.units, rank: r.rank ?? 1, students: r.students ?? 120 } : m === "grade" ? { subject: r.subject, units: r.units, grade: g ?? 2 } : { subject: r.subject, units: r.units, score: r.score ?? 80, mean: r.mean ?? 65, sd: r.sd ?? 15 })}
                    >
                      {m === "rank" ? "석차" : m === "grade" ? "등급" : "점수"}
                    </button>
                  ))}
                </div>
                {mode === "rank" && (
                  <div className={ipsi.gcInputs}>
                    <label>
                      석차
                      <input inputMode="numeric" value={r.rank ?? ""} onChange={(e) => setRow(i, { ...r, rank: toNum(e.target.value) })} />
                    </label>
                    <span>/</span>
                    <label>
                      수강자
                      <input inputMode="numeric" value={r.students ?? ""} onChange={(e) => setRow(i, { ...r, students: toNum(e.target.value) })} />
                    </label>
                    {r.rank && r.students ? <small>위에서 {Math.round((r.rank / r.students) * 1000) / 10}%</small> : null}
                  </div>
                )}
                {mode === "grade" && (
                  <div className={ipsi.gcGrades}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button key={n} type="button" aria-pressed={r.grade === n} style={{ "--c": GRADE_COLOR[n] } as CSSProperties} onClick={() => setRow(i, { ...r, grade: n })}>
                        {n}
                      </button>
                    ))}
                  </div>
                )}
                {mode === "score" && (
                  <div className={ipsi.gcInputs}>
                    <label>
                      원점수
                      <input inputMode="decimal" value={r.score ?? ""} onChange={(e) => setRow(i, { ...r, score: toNum(e.target.value) })} />
                    </label>
                    <label>
                      평균
                      <input inputMode="decimal" value={r.mean ?? ""} onChange={(e) => setRow(i, { ...r, mean: toNum(e.target.value) })} />
                    </label>
                    <label>
                      표준편차
                      <input inputMode="decimal" value={r.sd ?? ""} onChange={(e) => setRow(i, { ...r, sd: toNum(e.target.value) })} />
                    </label>
                    {r.score !== undefined && (
                      <small>
                        성취도 {achievementOf(r.score)}
                        {top !== null ? ` · 위에서 약 ${Math.round(top * 1000) / 10}% · Z ${round2((r.score - r.mean!) / r.sd!)}` : ""}
                      </small>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <button type="button" className={ipsi.gcAdd} onClick={addRow}>
          + 과목 추가
        </button>
      </section>

      {gains.length > 0 && (
        <>
          <h3 className={ipsi.vbNum}>
            <i>#1</i>어디를 올리면 제일 좋을까?
          </h3>
          <ol className={ipsi.gcGains}>
            {gains.map((x, k) => (
              <li key={x.subject}>
                <em>{k + 1}</em>
                <span>
                  {x.subject} {x.from}→{x.from - 1}등급
                </span>
                <b className={ipsi.num}>−{x.delta.toFixed(2)}</b>
              </li>
            ))}
          </ol>
          <p className={ipsi.gcHint}>한 등급 올리면 평균이 이만큼 좋아져요. 단위수가 큰 과목일수록 많이 움직여요.</p>
        </>
      )}

      <h3 className={ipsi.vbNum}>
        <i>#2</i>등급 컷 석차
      </h3>
      <section className={ipsi.gcCard}>
        <div className={ipsi.gcHead}>
          <b>수강자 수로 계산</b>
          <label className={ipsi.gcInline}>
            수강자
            <input inputMode="numeric" value={students} onChange={(e) => setStudents(e.target.value.replace(/\D/g, "").slice(0, 4))} />명
          </label>
        </div>
        {N > 0 ? (
          <div className={`${ipsi.gcCuts} ${ipsi.num}`}>
            {[1, 2, 3, 4, 5].map((g) => (
              <div key={g} style={{ "--c": GRADE_COLOR[g] } as CSSProperties}>
                <b>{g}등급</b>
                <span>{g === 5 ? `${N}등까지` : `${rankFor(g, N)}등 안`}</span>
                <small>{[10, 34, 66, 90, 100][g - 1]}%</small>
              </div>
            ))}
          </div>
        ) : (
          <p className={ipsi.gcHint}>수강자 수를 넣어요.</p>
        )}
        <p className={ipsi.gcHint}>5등급제(2022 개정): 1등급 10% · 2등급 24% · 3등급 32% · 4등급 24% · 5등급 10%. 동점자는 중간 석차로 계산해요.</p>
      </section>
    </>
  );
}
