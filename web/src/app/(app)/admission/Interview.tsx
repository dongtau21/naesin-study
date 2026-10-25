"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Scores } from "@/lib/admission";
import { fillerCount, IQ_SOURCES, type InterviewGrade, type InterviewQ, type IqSource } from "@/lib/interview";
import ipsi from "./ipsi.module.css";

const LIMIT = 90;
const SRC_COLOR: Record<IqSource, string> = { 생기부: "#782EF8", "대학 공통": "#2F8CFF", 전공: "#14B89A", "선배 기출": "#FF8A3D" };
const STEPS = ["생기부 요약 읽는 중", "지원 학과 맞춰 보는 중", "예상 질문 고르는 중", "꼬리 질문 붙이는 중"];

type Rec = { start: () => void; stop: () => void } | null;
type SRLike = { lang: string; interimResults: boolean; continuous: boolean; onresult: ((e: { resultIndex: number; results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null; onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null; start: () => void; stop: () => void };

/** 기기 음성 인식 (사파리 · 크롬). 안 되면 null → 글로 쓰기 */
function speech(onText: (finalText: string, interim: string) => void, onFail: (why: string) => void): Rec {
  const W = window as unknown as { SpeechRecognition?: new () => SRLike; webkitSpeechRecognition?: new () => SRLike };
  const SR = W.SpeechRecognition ?? W.webkitSpeechRecognition;
  if (!SR) return null;
  let finalText = "";
  let on = false;
  let r: SRLike | null = null;
  const make = () => {
    const x = new SR();
    x.lang = "ko-KR";
    x.interimResults = true;
    x.continuous = true;
    x.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) finalText += `${t} `;
        else interim += t;
      }
      onText(finalText, interim);
    };
    // 아이폰은 말이 끊기면 혼자 멈춤 → 녹음 중이면 다시 켬
    x.onend = () => {
      if (on) {
        try {
          r = make();
          r.start();
        } catch {
          on = false;
        }
      }
    };
    x.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        on = false;
        onFail("마이크를 쓸 수 없어요. 설정에서 마이크를 허용하거나 글로 써 주세요.");
      }
    };
    return x;
  };
  return {
    start() {
      on = true;
      finalText = "";
      r = make();
      r.start();
    },
    stop() {
      on = false;
      r?.stop();
    },
  };
}

/**
 * 면접 연습 (시안 v1 8 A · 바이브온 면접ON + 진학사 AI 모의면접): 지원 대학·학과 → 예상 질문(내 생기부 · 대학 공통 · 전공 · 선배 기출) →
 * 한 질문 골라 1분 30초 말하기(음성 인식, 글로도 됨) → AI 면접관 점수(내용 · 논리 · 전공 연결 · 말버릇) · 잘한 점 · 고칠 점 · 더 좋은 답 · 꼬리 질문.
 */
export function Interview({ scores, onChange }: { scores: Scores; onChange: (s: Scores) => void }) {
  const saved = scores.interview;
  const firstLike = scores.likes[0] ? `${scores.likes[0].univ} ${scores.likes[0].dept}` : "";
  const [target, setTarget] = useState(saved?.target || firstLike);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<IqSource | "전체">("전체");
  const [open, setOpen] = useState<InterviewQ | null>(null);
  const qs = saved?.qs ?? [];
  const report = scores.profile?.report;

  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => setStep((s) => Math.min(STEPS.length - 1, s + 1)), 4000);
    return () => clearInterval(t);
  }, [busy]);

  async function make(seniors: boolean) {
    setBusy(true);
    setStep(0);
    setError(null);
    try {
      const r = (await (
        await fetch("/api/admission", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "interview", target: target.trim(), report, acts: scores.profile?.acts ?? "", dream: scores.profile?.dream ?? "", seniors }) })
      ).json()) as { ok: boolean; qs?: InterviewQ[]; reason?: string };
      if (r.ok && r.qs?.length) {
        const keep = seniors ? qs.filter((q) => q.src !== "선배 기출") : [];
        onChange({ ...scores, interview: { target: target.trim(), qs: [...keep, ...r.qs].slice(0, 40), log: saved?.log ?? [] } });
      } else setError(r.ok ? (seniors ? "선배 면접 후기를 못 찾았어요. 대학·학과 이름을 정확히 써 봐요." : "질문을 못 만들었어요. 다시 눌러 주세요.") : "AI가 바빠요. 잠시 뒤 다시 눌러 주세요.");
    } catch {
      setError("인터넷이 끊겼어요. 다시 눌러 주세요.");
    }
    setBusy(false);
  }

  const list = qs.filter((q) => filter === "전체" || q.src === filter);
  const bestOf = (id: string) => Math.max(-1, ...(saved?.log ?? []).filter((l) => l.id === id).map((l) => l.total));
  const tried = new Set((saved?.log ?? []).map((l) => l.id));
  const avg = saved?.log.length ? Math.round(saved.log.slice(-10).reduce((n, l) => n + l.total, 0) / Math.min(10, saved.log.length)) : null;

  if (open)
    return (
      <Practice
        q={open}
        target={target}
        scores={scores}
        onDone={(total) => onChange({ ...scores, interview: { target: target.trim(), qs, log: [...(saved?.log ?? []), { id: open.id, total, at: new Date().toISOString() }].slice(-100) } })}
        onClose={() => setOpen(null)}
      />
    );

  return (
    <>
      <section className={ipsi.jhCard} style={{ margin: "4px 16px 0" }}>
        <h2>면접 연습</h2>
        <p className={ipsi.jhLine}>지원할 대학·학과와 내 생기부로 예상 질문을 만들어요. 질문을 골라 말로 답하면 AI 면접관이 점수와 고칠 점을 알려 줘요.</p>
        <label className={ipsi.lab}>
          지원 대학 · 학과
          <span className={ipsi.field}>
            <input value={target} onChange={(e) => setTarget(e.target.value.slice(0, 60))} placeholder="예: 부산대 수학교육과" />
          </span>
        </label>
        {scores.likes.length > 0 && (
          <div className={ipsi.quick} style={{ margin: "8px 0 0" }}>
            {scores.likes.slice(0, 6).map((l) => (
              <button key={`${l.univ}|${l.dept}|${l.type}`} type="button" onClick={() => setTarget(`${l.univ} ${l.dept}`)}>
                {l.univ} {l.dept}
              </button>
            ))}
          </div>
        )}
        {!report && <p className={ipsi.jhHint}>생기부 리포트를 먼저 만들면 내 기록으로 콕 집는 질문이 더 많이 나와요.</p>}
        <button type="button" className={ipsi.violetBtn} onClick={() => make(false)} disabled={busy}>
          {busy ? "질문 만드는 중…" : qs.length ? "질문 새로 만들기" : "예상 질문 만들기"}
        </button>
        {qs.length > 0 && !busy && (
          <button type="button" className={ipsi.linkBtn} onClick={() => make(true)}>
            웹에서 선배 면접 후기 찾아 ‘선배 기출’ 더하기
          </button>
        )}
      </section>

      {busy && (
        <div className={ipsi.working} aria-live="polite">
          <b>{target || "희망 진로"} 면접 질문 만드는 중</b>
          <ol>
            {STEPS.map((s, i) => (
              <li key={s} data-on={i === step || undefined} data-done={i < step || undefined}>
                {s}
                {i === step ? "…" : ""}
              </li>
            ))}
          </ol>
        </div>
      )}
      {error && (
        <p className={ipsi.error} role="alert">
          {error}
        </p>
      )}

      {qs.length > 0 && (
        <>
          <div className={ipsi.ivHead}>
            <b>
              예상 질문 {qs.length}개{saved?.target ? ` · ${saved.target}` : ""}
            </b>
            {avg !== null && <span>최근 평균 {avg}점</span>}
          </div>
          <div className={ipsi.pills} role="radiogroup" aria-label="질문 종류" style={{ margin: "8px 16px 0" }}>
            {(["전체", ...IQ_SOURCES] as const)
              .filter((s) => s === "전체" || qs.some((q) => q.src === s))
              .map((s) => (
                <button key={s} type="button" role="radio" aria-checked={filter === s} onClick={() => setFilter(s)}>
                  {s} {s === "전체" ? qs.length : qs.filter((q) => q.src === s).length}
                </button>
              ))}
          </div>
          <ul className={ipsi.ivList}>
            {list.map((q) => {
              const best = bestOf(q.id);
              return (
                <li key={q.id}>
                  <button type="button" onClick={() => setOpen(q)} style={{ "--c": SRC_COLOR[q.src] } as CSSProperties}>
                    <span className={ipsi.ivSrc}>{q.src}</span>
                    <b>{q.q}</b>
                    <small>{q.why}</small>
                    <em>{tried.has(q.id) ? `최고 ${best}점 · 다시 연습` : "말로 답하기 ›"}</em>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </>
  );
}

/** 질문 하나 연습: 말하기(1분 30초) → 채점 결과 */
function Practice({ q, target, scores, onDone, onClose }: { q: InterviewQ; target: string; scores: Scores; onDone: (total: number) => void; onClose: () => void }) {
  const [text, setText] = useState("");
  const [interim, setInterim] = useState("");
  const [rec, setRec] = useState(false);
  const [sec, setSec] = useState(0);
  const [grading, setGrading] = useState(false);
  const [grade, setGrade] = useState<InterviewGrade | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [noMic, setNoMic] = useState(false);
  const r = useRef<Rec>(null);
  const started = useRef<number>(0);

  useEffect(() => {
    if (!rec) return;
    const t = setInterval(() => setSec(Math.round((Date.now() - started.current) / 1000)), 250);
    return () => clearInterval(t);
  }, [rec]);
  useEffect(() => () => r.current?.stop(), []);

  function toggle() {
    if (rec) {
      r.current?.stop();
      setRec(false);
      setInterim("");
      return;
    }
    const s = speech(
      (f, i) => {
        setText(f);
        setInterim(i);
      },
      (why) => {
        setError(why);
        setRec(false);
      },
    );
    if (!s) {
      setNoMic(true);
      return;
    }
    r.current = s;
    setText("");
    setGrade(null);
    setError(null);
    started.current = Date.now();
    setSec(0);
    s.start();
    setRec(true);
  }

  async function submit() {
    r.current?.stop();
    setRec(false);
    const answer = `${text} ${interim}`.trim();
    if (answer.length < 5) return setError("답이 너무 짧아요. 말하거나 써 주세요.");
    setGrading(true);
    setError(null);
    try {
      const res = (await (
        await fetch("/api/admission", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ kind: "interview_grade", target, q: q.q, why: q.why, answer, seconds: sec, fillers: fillerCount(answer), report: scores.profile?.report, acts: scores.profile?.acts ?? "" }),
        })
      ).json()) as { ok: boolean; grade?: InterviewGrade };
      if (res.ok && res.grade) {
        setGrade(res.grade);
        onDone(res.grade.total);
      } else setError("AI 면접관이 바빠요. 다시 눌러 주세요.");
    } catch {
      setError("인터넷이 끊겼어요. 다시 눌러 주세요.");
    }
    setGrading(false);
  }

  const answer = `${text}${interim ? ` ${interim}` : ""}`;
  const fillers = fillerCount(answer);
  const over = sec > LIMIT;

  return (
    <>
      <div className={ipsi.ivTop}>
        <button type="button" className={ipsi.linkBtn} style={{ margin: 0 }} onClick={onClose}>
          ‹ 질문 목록
        </button>
        <span className={ipsi.ivSrc} style={{ "--c": SRC_COLOR[q.src] } as CSSProperties}>
          {q.src}
        </span>
      </div>
      <section className={ipsi.ivQ}>
        <small>{target || "면접"}</small>
        <h3>{q.q}</h3>
        <p>출제 의도 · {q.why}</p>
        {q.url && (
          <a href={q.url} target="_blank" rel="noreferrer">
            선배 후기 원문 보기
          </a>
        )}
      </section>

      {!grade && (
        <section className={ipsi.ivMic}>
          <button type="button" className={ipsi.micBtn} data-on={rec || undefined} onClick={toggle} aria-label={rec ? "말하기 멈추기" : "말로 답하기"}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {rec ? <rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" /> : <path fill="currentColor" d="M12 15a3.5 3.5 0 0 0 3.5-3.5v-5a3.5 3.5 0 0 0-7 0v5A3.5 3.5 0 0 0 12 15Zm6-3.5a6 6 0 0 1-12 0H4.5a7.5 7.5 0 0 0 6.75 7.46V21h1.5v-2.04a7.5 7.5 0 0 0 6.75-7.46H18Z" />}
            </svg>
          </button>
          <div className={ipsi.ivTime} data-over={over || undefined}>
            <b className={ipsi.num}>
              {Math.floor(sec / 60)}:{String(sec % 60).padStart(2, "0")}
            </b>
            <span>{rec ? (over ? "1분 30초 넘었어요 — 마무리해요" : "말하는 중… 1분 30초 안에") : noMic ? "이 기기는 음성 인식이 안 돼요 — 아래에 써 주세요" : "버튼을 누르고 면접처럼 말해요"}</span>
            <i aria-hidden="true">
              <i style={{ width: `${Math.min(100, (sec / LIMIT) * 100)}%` }} />
            </i>
          </div>
          <textarea className={ipsi.area} rows={5} value={answer} onChange={(e) => (setText(e.target.value.slice(0, 3000)), setInterim(""))} placeholder="말한 내용이 여기 글자로 떠요. 직접 써도 돼요." aria-label="내 답" />
          <p className={ipsi.jhHint}>
            말버릇(음·어·그…) {fillers}번 · {answer.trim().length}자
          </p>
          {error && (
            <p className={ipsi.error} role="alert" style={{ margin: "8px 0 0" }}>
              {error}
            </p>
          )}
          <button type="button" className={ipsi.violetBtn} onClick={submit} disabled={grading || answer.trim().length < 5}>
            {grading ? "AI 면접관이 듣는 중…" : "AI 면접관에게 채점받기"}
          </button>
        </section>
      )}

      {grade && (
        <section className={ipsi.ivGrade}>
          <div className={ipsi.ivTotal}>
            <small>AI 면접관</small>
            <b className={ipsi.num}>{grade.total}점</b>
          </div>
          <div className={ipsi.ivBars}>
            {(
              [
                ["내용", grade.content],
                ["논리", grade.logic],
                ["전공 연결", grade.major],
                ["말버릇", grade.delivery],
              ] as const
            ).map(([k, v]) => (
              <div key={k}>
                <span>{k}</span>
                <i aria-hidden="true">
                  <i style={{ width: `${v * 10}%` }} />
                </i>
                <b className={ipsi.num}>{v}</b>
              </div>
            ))}
          </div>
          <div className={ipsi.ivNote} data-tone="good">
            <b>👍 잘한 점</b>
            <p>{grade.good}</p>
          </div>
          <div className={ipsi.ivNote} data-tone="fix">
            <b>🛠 먼저 고칠 점</b>
            <p>{grade.fix}</p>
          </div>
          <div className={ipsi.ivNote}>
            <b>💬 이렇게 말하면 더 좋아요</b>
            <p>{grade.better}</p>
          </div>
          <div className={ipsi.ivNote} data-tone="follow">
            <b>❓ 꼬리 질문</b>
            <p>{grade.follow}</p>
            {q.follow.length > 0 && <small>예상 꼬리 질문: {q.follow.join(" / ")}</small>}
          </div>
          <details className={ipsi.ivMine}>
            <summary>내 답 다시 보기</summary>
            <p>{answer}</p>
          </details>
          <button type="button" className={ipsi.violetBtn} onClick={() => (setGrade(null), setText(""), setSec(0))}>
            한 번 더 말하기
          </button>
          <button type="button" className={ipsi.linkBtn} onClick={onClose}>
            다른 질문 고르기
          </button>
        </section>
      )}
    </>
  );
}
