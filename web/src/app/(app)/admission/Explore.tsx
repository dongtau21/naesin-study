"use client";

import { useEffect, useState, type CSSProperties } from "react";
import type { Scores } from "@/lib/admission";
import { METHODS, type Method, type Topic } from "@/lib/explore";
import ipsi from "./ipsi.module.css";

const SUBJECTS = ["국어", "영어", "수학", "한국사", "통합사회", "통합과학", "물리", "화학", "생명과학", "지구과학", "정보", "경제", "윤리", "지리", "미술", "음악", "체육"];
const STEPS = ["시작점 읽는 중", "희망 진로랑 이어 보는 중", "주제 6개 고르는 중", "목차 · 흔한 정도 붙이는 중"];
const COMMON_COLOR = { 낮음: "#14B89A", 보통: "#F2B705", 높음: "#F2546B" } as const;
type From = "sgb" | "write" | "subject";

/** 생기부 리포트에서 이어갈 만한 문장들 (행동특성 인용 · 주요 역량 · 적은 활동 한 줄씩) */
function sgbLines(scores: Scores): string[] {
  const r = scores.profile?.report;
  const acts = (scores.profile?.acts ?? "").split("\n").map((l) => l.trim()).filter((l) => l.length > 6);
  return [...(r?.quotes.map((q) => q.text) ?? []), ...(r?.top.map((t) => `${t.name}: ${t.desc}`) ?? []), ...acts].slice(0, 12);
}

/**
 * 탐구 설계 (시안 v1 7 A · 바이브온 탐구ON + 진학사 탐구 경쟁력 진단): 시작 3갈래 → 심화/다각화 · 방식 → 주제 카드 6개
 * (계열 · 방식 칩 · 융합 · 흔한 정도 · 목차 5단 · 이어갈 활동 · 도서). ☆ 저장 → 저장한 주제 비교.
 */
export function Explore({ scores, onChange }: { scores: Scores; onChange: (s: Scores) => void }) {
  const lines = sgbLines(scores);
  const [from, setFrom] = useState<From>(lines.length ? "sgb" : "write");
  const [pick, setPick] = useState(0);
  const [text, setText] = useState("");
  const [subject, setSubject] = useState("통합과학");
  const [mode, setMode] = useState<"deep" | "wide">("deep");
  const [method, setMethod] = useState<Method | "">("");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [chip, setChip] = useState<Method | "전체">("전체");
  const [openId, setOpenId] = useState<string | null>(null);
  const [view, setView] = useState<"new" | "saved">("new");
  const saved = scores.topics ?? [];

  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => setStep((s) => Math.min(STEPS.length - 1, s + 1)), 3500);
    return () => clearInterval(t);
  }, [busy]);

  async function run() {
    const seed = from === "sgb" ? lines[pick] ?? "" : from === "write" ? text.trim() : `${subject}에서 관심 있는 것: ${text.trim() || "(아직 없음)"}`;
    if (from !== "subject" && !seed) return setError(from === "write" ? "탐구하고 싶은 걸 한 줄이라도 써 주세요" : "생기부 문장을 골라 주세요");
    setBusy(true);
    setStep(0);
    setError(null);
    try {
      const r = (await (
        await fetch("/api/admission", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ kind: "explore", from: from === "sgb" ? "내 생기부 문장" : from === "write" ? "직접 쓴 글" : "과목", seed, subject: from === "subject" ? subject : "", mode, method, dream: scores.profile?.dream ?? "" }),
        })
      ).json()) as { ok: boolean; topics?: Topic[] };
      if (r.ok && r.topics?.length) {
        setTopics(r.topics);
        setChip("전체");
        setView("new");
        setOpenId(r.topics[0].id);
      } else setError("주제를 못 만들었어요. 다시 눌러 주세요.");
    } catch {
      setError("인터넷이 끊겼어요. 다시 눌러 주세요.");
    }
    setBusy(false);
  }

  const isSaved = (t: Topic) => saved.some((s) => s.title === t.title);
  const toggleSave = (t: Topic) => onChange({ ...scores, topics: isSaved(t) ? saved.filter((s) => s.title !== t.title) : [t, ...saved].slice(0, 20) });
  const list = (view === "new" ? topics : saved).filter((t) => chip === "전체" || t.methods.includes(chip));

  return (
    <>
      <section className={ipsi.jhCard} style={{ margin: "4px 16px 0" }}>
        <h2>탐구 설계</h2>
        <p className={ipsi.jhLine}>어디서 시작할지 고르면 세특 · 탐구 보고서 주제 6개를 목차까지 짜 줘요.</p>
        <div className={ipsi.exFrom} role="radiogroup" aria-label="시작점">
          {(
            [
              ["sgb", "📝", "내 생기부 문장"],
              ["write", "✏️", "직접 쓰기"],
              ["subject", "🔍", "과목 고르기"],
            ] as const
          ).map(([id, icon, name]) => (
            <button key={id} type="button" role="radio" aria-checked={from === id} onClick={() => setFrom(id)} disabled={id === "sgb" && !lines.length}>
              <span aria-hidden="true">{icon}</span>
              {name}
            </button>
          ))}
        </div>
        {from === "sgb" && (
          <ul className={ipsi.exLines}>
            {lines.map((l, i) => (
              <li key={i}>
                <label>
                  <input type="radio" name="sgb-line" checked={pick === i} onChange={() => setPick(i)} />
                  <span>{l}</span>
                </label>
              </li>
            ))}
          </ul>
        )}
        {from === "write" && <textarea className={ipsi.area} rows={3} value={text} onChange={(e) => setText(e.target.value.slice(0, 400))} placeholder="예: 미적분 시간에 감염병 확산을 그래프로 그려 봤는데 더 해 보고 싶어요" />}
        {from === "subject" && (
          <>
            <div className={ipsi.pills} role="radiogroup" aria-label="과목" style={{ marginTop: 10 }}>
              {SUBJECTS.map((s) => (
                <button key={s} type="button" role="radio" aria-checked={subject === s} data-vb onClick={() => setSubject(s)}>
                  {s}
                </button>
              ))}
            </div>
            <span className={ipsi.field} style={{ marginTop: 8 }}>
              <input value={text} onChange={(e) => setText(e.target.value.slice(0, 120))} placeholder="관심 있는 것 (비워도 돼요)" />
            </span>
          </>
        )}
        <div className={ipsi.exMode} role="radiogroup" aria-label="방향">
          <button type="button" role="radio" aria-checked={mode === "deep"} onClick={() => setMode("deep")}>
            <b>심화</b>
            <span>더 깊게</span>
          </button>
          <button type="button" role="radio" aria-checked={mode === "wide"} onClick={() => setMode("wide")}>
            <b>다각화</b>
            <span>다른 과목으로</span>
          </button>
        </div>
        <div className={ipsi.pills} role="radiogroup" aria-label="탐구 방식" style={{ marginTop: 10 }}>
          <button type="button" role="radio" aria-checked={method === ""} data-vb onClick={() => setMethod("")}>
            방식 상관없음
          </button>
          {METHODS.map((m) => (
            <button key={m} type="button" role="radio" aria-checked={method === m} data-vb onClick={() => setMethod(m)}>
              {m}
            </button>
          ))}
        </div>
        <button type="button" className={ipsi.violetBtn} onClick={run} disabled={busy}>
          {busy ? "주제 짜는 중…" : "탐구 주제 만들기"}
        </button>
      </section>

      {busy && (
        <div className={ipsi.working} aria-live="polite">
          <b>탐구 주제 설계 중</b>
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

      {(topics.length > 0 || saved.length > 0) && (
        <>
          <nav className={ipsi.jhTabs} role="tablist" aria-label="주제 목록">
            <button type="button" role="tab" aria-selected={view === "new"} onClick={() => setView("new")} disabled={!topics.length}>
              새 주제 {topics.length || ""}
            </button>
            <button type="button" role="tab" aria-selected={view === "saved"} onClick={() => setView("saved")}>
              저장한 주제 {saved.length}
            </button>
          </nav>
          <div className={ipsi.pills} role="radiogroup" aria-label="방식으로 보기" style={{ margin: "10px 16px 0" }}>
            {(["전체", ...METHODS] as const)
              .filter((m) => m === "전체" || (view === "new" ? topics : saved).some((t) => t.methods.includes(m)))
              .map((m) => (
                <button key={m} type="button" role="radio" aria-checked={chip === m} onClick={() => setChip(m)}>
                  {m}
                </button>
              ))}
          </div>
          {list.length === 0 && <p className={ipsi.jhHint} style={{ margin: "12px 16px 0" }}>{view === "saved" ? "☆를 누른 주제가 여기 모여요." : "이 방식의 주제가 없어요."}</p>}
          <ul className={ipsi.exCards}>
            {list.map((t) => (
              <li key={t.id}>
                <div className={ipsi.exCard}>
                  <div className={ipsi.exTop}>
                    <small>{t.field}</small>
                    <button type="button" className={ipsi.star} aria-pressed={isSaved(t)} aria-label="주제 저장" onClick={() => toggleSave(t)}>
                      {isSaved(t) ? "★" : "☆"}
                    </button>
                  </div>
                  <button type="button" className={ipsi.exTitle} aria-expanded={openId === t.id} onClick={() => setOpenId(openId === t.id ? null : t.id)}>
                    {t.title}
                  </button>
                  <div className={ipsi.exChips}>
                    {t.methods.map((m) => (
                      <span key={m}>{m}</span>
                    ))}
                    {t.fusion && <span data-fusion>융합</span>}
                    <span data-common style={{ "--c": COMMON_COLOR[t.common] } as CSSProperties}>
                      흔함 {t.common}
                    </span>
                  </div>
                  {openId === t.id && (
                    <div className={ipsi.exMore}>
                      <p className={ipsi.exWhy}>{t.why}</p>
                      <b>목차 5단</b>
                      <ol>
                        {t.toc.map((x, i) => (
                          <li key={i}>{x}</li>
                        ))}
                      </ol>
                      <div className={ipsi.exDiag}>
                        <b>이 주제, 흔할까? (AI 추정)</b>
                        <p>
                          <em style={{ color: COMMON_COLOR[t.common] }}>{t.common}</em> · {t.commonWhy}
                        </p>
                      </div>
                      {t.next.length > 0 && (
                        <>
                          <b>이어갈 다음 활동</b>
                          <ul>
                            {t.next.map((x, i) => (
                              <li key={i}>{x}</li>
                            ))}
                          </ul>
                        </>
                      )}
                      {t.books.length > 0 && <p className={ipsi.exBooks}>📚 {t.books.join(" · ")}</p>}
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
