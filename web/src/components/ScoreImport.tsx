"use client";

import { useEffect, useRef, useState } from "react";
import type { Scores } from "@/lib/admission";
import { shrink, toBase64 } from "@/lib/imageFile";
import { applyImport, KIND_NAME, type ImportKind, type ImportRow, type ScoreImport as Read } from "@/lib/scoreImport";
import styles from "./ScoreImport.module.css";

const TERM_NAMES = ["1학년 1학기", "1학년 2학기", "2학년 1학기", "2학년 2학기", "3학년 1학기"];
const STEPS = ["성적 화면 읽는 중", "과목 · 점수 찾는 중", "학기 성적인지 시험인지 보는 중", "표로 정리하는 중"];
type Pick = ImportKind | "auto";
const PICKS: { id: Pick; name: string }[] = [
  { id: "auto", name: "AI가 알아서" },
  { id: "term", name: "학기 성적(총합)" },
  { id: "mid", name: "중간고사" },
  { id: "final", name: "기말고사" },
];
type Shot = { name: string; mime: string; data: string; url: string };

/**
 * 성적 가져오기 (10-25 사용자: "리로스쿨 같은 학교 앱 성적으로 자동으로, 수동도 되게, 학기 총합 · 중간 · 기말 구분, 어렵지 않게"):
 * ① 종류 고르기(모르면 AI가 알아서) + 성적 화면 캡처 올리기(또는 글 붙여넣기) → ② AI가 읽는 동안 단계 표시 →
 * ③ 미리보기: 종류 · 학기 바꾸기, 과목마다 체크 · 숫자 고치기 → "N과목 넣기". 넣은 뒤엔 원래 화면에서 손으로도 계속 고칠 수 있다.
 */
export function ScoreImport({ scores, onApply, onClose }: { scores: Scores; onApply: (s: Scores) => void; onClose: () => void }) {
  const [pick, setPick] = useState<Pick>("auto");
  const [shots, setShots] = useState<Shot[]>([]);
  const [text, setText] = useState("");
  const [typing, setTyping] = useState(false);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [read, setRead] = useState<Read | null>(null);
  const [kind, setKind] = useState<ImportKind>("term");
  const [term, setTerm] = useState(TERM_NAMES[0]);
  const [rows, setRows] = useState<(ImportRow & { on: boolean })[]>([]);
  const [done, setDone] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", esc);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", esc);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => setStep((s) => Math.min(STEPS.length - 1, s + 1)), 2500);
    return () => clearInterval(t);
  }, [busy]);

  async function add(list: FileList | null) {
    if (!list?.length) return;
    setError(null);
    const next: Shot[] = [];
    for (const f of [...list].slice(0, 4)) {
      if (!f.type.startsWith("image/")) continue;
      const b = await shrink(f);
      next.push({ name: f.name, mime: "image/jpeg", data: await toBase64(b), url: URL.createObjectURL(b) });
    }
    setShots([...shots, ...next].slice(0, 4));
  }

  async function run() {
    if (!shots.length && !text.trim()) return setError("성적 화면 캡처를 올리거나 글을 붙여넣어요");
    setBusy(true);
    setStep(0);
    setError(null);
    try {
      const r = (await (
        await fetch("/api/scores/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ files: shots.map(({ mime, data }) => ({ mime, data })), text, kind: pick === "auto" ? null : pick }) })
      ).json()) as { ok: boolean; reason?: string } & Read;
      if (!r.ok || !r.rows?.length) {
        setError(r.ok ? "성적 숫자를 못 찾았어요. 표가 다 보이게 캡처해서 다시 올려요." : r.reason === "quota" || r.reason === "rate" ? "오늘 AI를 너무 많이 썼어요. 잠시 뒤 다시 해요." : "AI가 바빠요. 다시 눌러 주세요.");
      } else {
        setRead(r);
        setKind(pick === "auto" ? r.kind : pick);
        setTerm(r.year && r.semester ? `${r.year}학년 ${r.semester}학기` : (scores.terms.at(-1)?.name ?? TERM_NAMES[0]));
        setRows(r.rows.map((x) => ({ ...x, on: true })));
      }
    } catch {
      setError("인터넷이 끊겼거나 사진이 너무 커요. 다시 해 봐요.");
    }
    setBusy(false);
  }

  function apply() {
    const chosen = rows.filter((r) => r.on);
    onApply(applyImport(scores, kind, chosen, term));
    setDone(kind === "term" ? `${term} 성적표에 ${chosen.length}과목 넣었어요` : `${KIND_NAME[kind]} 점수 ${chosen.filter((r) => r.score !== null).length}과목 넣었어요`);
    setTimeout(onClose, 1400);
  }

  const setCell = (i: number, k: keyof ImportRow, raw: string) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: raw.trim() === "" ? null : Number(raw.replace(/[^\d.]/g, "")) } : r)));
  const cell = (r: ImportRow, i: number, k: keyof ImportRow, label: string) => (
    <label className={styles.cell}>
      <small>{label}</small>
      <input inputMode="decimal" value={(r[k] as number | null) ?? ""} placeholder="—" onChange={(e) => setCell(i, k, e.target.value)} />
    </label>
  );
  const termOptions = [...new Set([...scores.terms.map((t) => t.name), ...TERM_NAMES, term])];
  const replacing = kind === "term" && (scores.terms.find((t) => t.name === term)?.rows.length ?? 0) > 0;
  const count = rows.filter((r) => r.on).length;

  return (
    <div className={styles.sheet} role="dialog" aria-modal="true" aria-label="학교 앱 성적 가져오기" onClick={onClose}>
      <div className={styles.body} onClick={(e) => e.stopPropagation()}>
        <header className={styles.head}>
          <h2>{read ? "읽은 성적 확인" : "학교 앱 성적 가져오기"}</h2>
          <button type="button" className={styles.x} aria-label="닫기" onClick={onClose}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </header>

        {done ? (
          <p className={styles.done} role="status">
            <span aria-hidden="true">✓</span>
            {done}
          </p>
        ) : busy ? (
          <div className={styles.reading} aria-live="polite">
            <span className={styles.ring} aria-hidden="true" />
            <ol>
              {STEPS.map((s, i) => (
                <li key={s} data-on={i === step || undefined} data-done={i < step || undefined}>
                  {s}
                </li>
              ))}
            </ol>
          </div>
        ) : !read ? (
          <>
            <p className={styles.lead}>리로스쿨 · 학교 앱 · 나이스에서 성적 화면을 캡처해서 올리면 AI가 읽어서 채워 줘요. 캡처는 읽기에만 쓰고 저장하지 않아요.</p>
            <b className={styles.label}>
              <i>1</i>무슨 성적인가요?
            </b>
            <div className={styles.picks} role="radiogroup" aria-label="성적 종류">
              {PICKS.map((p) => (
                <button key={p.id} type="button" role="radio" aria-checked={pick === p.id} onClick={() => setPick(p.id)}>
                  {p.name}
                </button>
              ))}
            </div>
            <b className={styles.label}>
              <i>2</i>성적 화면 올리기
            </b>
            <button type="button" className={styles.drop} onClick={() => file.current?.click()}>
              <b>📸 캡처 올리기</b>
              <span>표가 다 보이게 · 4장까지</span>
            </button>
            <input ref={file} type="file" accept="image/*" multiple hidden onChange={(e) => (add(e.target.files), (e.target.value = ""))} />
            {shots.length > 0 && (
              <div className={styles.shots}>
                {shots.map((s, i) => (
                  <figure key={s.url}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- 방금 고른 캡처 미리보기 (blob 주소) */}
                    <img src={s.url} alt={`캡처 ${i + 1}`} />
                    <button type="button" aria-label={`캡처 ${i + 1} 빼기`} onClick={() => setShots(shots.filter((_, k) => k !== i))}>
                      ✕
                    </button>
                  </figure>
                ))}
              </div>
            )}
            <button type="button" className={styles.link} onClick={() => setTyping(!typing)}>
              {typing ? "붙여넣기 접기" : "캡처 대신 글을 복사해서 붙여넣을래요"}
            </button>
            {typing && <textarea className={styles.area} rows={5} value={text} onChange={(e) => setText(e.target.value.slice(0, 6000))} placeholder={"예)\n공통국어1 4단위 원점수 88 평균 71.2 표준편차 14.3 석차등급 2 수강자 212"} />}
            {error && (
              <p className={styles.error} role="alert">
                {error}
              </p>
            )}
            <button type="button" className={styles.go} onClick={run}>
              AI로 읽기
            </button>
          </>
        ) : (
          <>
            {read.note && <p className={styles.lead}>{read.note}</p>}
            <b className={styles.label}>종류</b>
            <div className={styles.picks} data-three role="radiogroup" aria-label="성적 종류">
              {(["term", "mid", "final"] as ImportKind[]).map((k) => (
                <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)}>
                  {KIND_NAME[k]}
                  {read.kind === k && <small>AI 판단</small>}
                </button>
              ))}
            </div>
            {kind === "term" && (
              <label className={styles.termPick}>
                넣을 학기
                <select value={term} onChange={(e) => setTerm(e.target.value)}>
                  {termOptions.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
            )}
            <p className={styles.hint}>{kind === "term" ? (replacing ? `${term}에 이미 있는 과목은 이걸로 바뀌어요.` : "내 성적 화면의 학기 성적표에 들어가요.") : kind === "mid" ? "기록 탭 성적의 중간고사 점수에 들어가요 (기말 목표 계산)." : "기말 점수가 들어가면 중간 · 수행과 합쳐 학기 예상 등급을 보여 줘요."}</p>
            <ul className={styles.rows}>
              {rows.map((r, i) => (
                <li key={i} data-off={!r.on || undefined}>
                  <label className={styles.check}>
                    <input type="checkbox" checked={r.on} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, on: e.target.checked } : x)))} />
                    <b>{r.subject}</b>
                    {r.subjectId === null && kind !== "term" && <small>앱 과목 아님 · 저장만</small>}
                  </label>
                  <div className={styles.cells}>
                    {kind === "term" && cell(r, i, "units", "단위")}
                    {cell(r, i, "score", kind === "term" ? "원점수" : "점수")}
                    {cell(r, i, "mean", "평균")}
                    {cell(r, i, "sd", "표준편차")}
                    {kind === "term" && cell(r, i, "grade", "등급")}
                    {kind === "term" && cell(r, i, "rank", "석차")}
                    {kind === "term" && cell(r, i, "students", "수강자")}
                  </div>
                </li>
              ))}
            </ul>
            <div className={styles.foot}>
              <button type="button" className={styles.ghost} onClick={() => setRead(null)}>
                다시 올리기
              </button>
              <button type="button" className={styles.go} disabled={!count} onClick={apply}>
                {count}과목 넣기
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
