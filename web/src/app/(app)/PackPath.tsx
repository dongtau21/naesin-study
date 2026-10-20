"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { Art } from "@/components/Art";
import { Button, buttonClassName } from "@/components/Button";
import { PushLink } from "@/components/PushLink";
import { EXAM_RANGE } from "@/lib/examRange";
import type { PackSubject } from "@/lib/packs";
import { readProgress } from "@/lib/packSteps";
import { pullProgress } from "@/lib/progressSync";
import type { PackSummary } from "@/lib/server/packs";
import type { ProjectSummary } from "@/lib/server/projects";
import type { PlanPrefs } from "@/lib/plan";
import { OPEN_PLAN, TodayPlan } from "./DailyPlan";
import { SUBJECTS } from "@/lib/setup";
import { pathOffset } from "@/lib/todayView";
import styles from "./homePath.module.css";

const CHECK = <path d="M7 13l4 4 8-9" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />;
const STAR = <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" fill="currentColor" />;
const LOCK = (
  <g fill="currentColor">
    <rect x="5" y="10.5" width="14" height="10" rx="2.5" />
    <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" strokeWidth="2.6" />
  </g>
);
const TROPHY = (
  <g fill="currentColor">
    <path d="M7 4h10v5a5 5 0 0 1-10 0z" />
    <path d="M7 6H4.5a2.5 2.5 0 0 0 2.6 4M17 6h2.5a2.5 2.5 0 0 1-2.6 4" fill="none" stroke="currentColor" strokeWidth="2" />
    <rect x="10.8" y="13" width="2.4" height="4" />
    <rect x="8" y="17" width="8" height="3" rx="1" />
  </g>
);

const ORDER: PackSubject[] = ["english", "korean_history", "social", "science"];
const SUBJECT_KEY = "home-subject";

type Progress = Record<string, { max: number; done: boolean; stages?: string[] }>;

/**
 * Home = the 돌다리, laid out ahead of time from the study packs (docs/pack-progress.md):
 * one unit per pack, one stone per stage of the fixed order. The student adds 내 자료 onto any unit.
 * Progress lives on this device (pack-session:<id>), so the path is drawn after mount.
 */
export function PackPath({ packs, notes, projects = [], examDays = null, plan = null, examDate = null }: { packs: PackSummary[]; notes: Record<string, number>; projects?: ProjectSummary[]; examDays?: number | null; plan?: PlanPrefs | null; examDate?: string | null }) {
  const router = useRouter();
  const [subject, setSubject] = useState<PackSubject>("english");
  const [progress, setProgress] = useState<Progress | null>(null);
  const [picking, setPicking] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState<PackSummary | null>(null);
  const focusRef = useRef<HTMLLIElement>(null);
  const subjectPicked = useRef(false);

  useEffect(() => {
    let live = true;
    const read = () => {
      const p: Progress = {};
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
    const t = setTimeout(() => {
      read();
      try {
        const saved = localStorage.getItem(SUBJECT_KEY) as PackSubject | null;
        if (saved && ORDER.includes(saved)) setSubject(saved);
      } catch {}
    }, 0);
    // then the server's copy (폰·아이패드 share one 진도), redrawn if anything came down
    pullProgress(packs.map((p) => p.id)).then(read);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [packs]);

  const list = packs.filter((p) => p.subject === subject);
  const info = SUBJECTS.find((s) => s.id === subject)!;
  // stone k of a pack is done once the session has gone past that stage's last step
  const stoneDone = (p: PackSummary, k: number) => !!progress && (progress[p.id]?.done || (progress[p.id]?.stages ? progress[p.id]!.stages!.includes(p.stages[k].key) : (progress[p.id]?.max ?? 0) >= p.stages[k].to));
  // 오늘 할 돌: 과목 상관없이 팩 id·돌 번호로
  const isDone = useCallback(
    (id: string, k: number) => {
      const p = packs.find((x) => x.id === id);
      return !!p && !!progress && (progress[p.id]?.done || (progress[p.id]?.stages ? progress[p.id]!.stages!.includes(p.stages[k].key) : (progress[p.id]?.max ?? 0) >= p.stages[k].to));
    },
    [packs, progress],
  );
  const now = (() => {
    for (const p of list) for (let k = 0; k < p.stages.length; k++) if (!stoneDone(p, k)) return { id: p.id, k };
    return null;
  })();
  const started = !!now && !!progress && (progress[now.id]?.max ?? 0) > 0;
  const nowUnit = Math.max(0, list.findIndex((p) => p.id === now?.id));
  const total = list.reduce((n, p) => n + p.stages.length, 0);
  const doneCount = list.reduce((n, p) => n + p.stages.filter((_, k) => stoneDone(p, k)).length, 0);

  useEffect(() => {
    if (!progress) return;
    // 매일 커리큘럼이 있으면 맨 위 "오늘 할 돌"부터 보이게 (돌다리로 내려가는 건 과목을 바꿀 때만)
    if (plan && !subjectPicked.current) return;
    let id = requestAnimationFrame(() => {
      id = requestAnimationFrame(() => focusRef.current?.scrollIntoView({ block: "center", behavior: "instant" }));
    });
    return () => cancelAnimationFrame(id);
  }, [progress, subject, plan]);

  function pick(s: PackSubject) {
    subjectPicked.current = true;
    setSubject(s);
    setOpen(null);
    setPicking(false);
    try {
      localStorage.setItem(SUBJECT_KEY, s);
    } catch {}
  }

  let n = 0;
  return (
    <section className={styles.path} aria-label="공부 길" style={{ "--c": info.color } as CSSProperties}>
      <div className={styles.bar}>
        <button type="button" className={styles.pill} onClick={() => setPicking(true)} aria-haspopup="dialog">
          <i style={{ background: info.color }} aria-hidden="true" />
          {info.name}
          <span aria-hidden="true">▾</span>
        </button>
        <button type="button" className={styles.amountPill} onClick={() => window.dispatchEvent(new Event(OPEN_PLAN))} aria-haspopup="dialog" aria-label="하루 분량">
          분량
        </button>
        <PushLink href="/friends" className={styles.friendsLink} aria-label="친구">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="9" cy="8" r="3.5" fill="currentColor" />
            <circle cx="17" cy="9" r="2.8" fill="currentColor" opacity="0.6" />
            <path d="M2.5 19c.6-3.6 3.3-5.5 6.5-5.5s5.9 1.9 6.5 5.5z" fill="currentColor" />
            <path d="M15.5 13.6c2.9-.3 5.3 1.3 6 4.4h-4.6" fill="currentColor" opacity="0.6" />
          </svg>
        </PushLink>
        <PushLink href="/timer" className={styles.friendsLink} aria-label="공부 타이머">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="13.5" r="7.5" fill="none" stroke="currentColor" strokeWidth="2.6" />
            <path d="M12 9.5v4.2l2.6 1.6M9.5 3h5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
          </svg>
        </PushLink>
        <span className={styles.goalChip} aria-label={`${info.name} 돌 ${total}개 중 ${doneCount}개 끝`}>
          <svg viewBox="0 0 36 36" aria-hidden="true">
            <circle cx="18" cy="18" r="15" />
            <circle cx="18" cy="18" r="15" style={{ strokeDasharray: `${total ? (doneCount / total) * 94.2 : 0} 94.2` }} />
          </svg>
          {doneCount}/{total}
        </span>
      </div>

      <TodayPlan packs={packs} isDone={isDone} ready={!!progress} projects={projects} plan={plan} examDate={examDate} />
      <MyPaths projects={projects} examDays={examDays} />

      <p className={styles.rangeCard}>
        <b>기말 범위</b>
        <span>{EXAM_RANGE[subject]}</span>
      </p>

      {list.length === 0 && (
        <div className={styles.planCard}>
          <p><b>{info.name}는 준비 중이에요.</b> 교과서·문제집을 하나도 빼지 않고 정리하는 중이라 곧 열려요. 지금은 영어·한국사부터 해요!</p>
        </div>
      )}

      {list[nowUnit] && (
        <header className={styles.unitBar}>
          <span>{nowUnit + 1}단원</span>
          <b>{list[nowUnit].title}</b>
        </header>
      )}

      <div key={subject} className={styles.course}>
        {progress &&
          list.map((p, i) => (
            <div key={p.id} className={styles.section}>
              <div className={styles.unitCard}>
                <span>
                  {i + 1}단원{p.pages ? ` · ${p.pages}` : ""}
                </span>
                <b>{p.title}</b>
                <small>
                  개념 {p.lines}줄 · 문제 {p.questions}개{notes[p.id] ? ` · 내 자료 ${notes[p.id]}개` : ""}
                </small>
                <button type="button" className={styles.addMine} onClick={() => setAdding(p)}>
                  ＋ 내 자료
                </button>
              </div>
              <ol className={styles.stones}>
                <li aria-hidden="true" className={styles.art} data-side={i % 2 ? "right" : "left"}>
                  <Art name={subject} />
                </li>
                {p.stages.map((st, k) => {
                  const key = `${p.id}:${k}`;
                  const shift = { "--x": `${pathOffset(n++)}px` } as CSSProperties;
                  const isNow = now?.id === p.id && now.k === k;
                  const done = stoneDone(p, k);
                  const href = `/study/${p.id}?stage=${k}`;
                  if (isNow)
                    return (
                      <li key={key} ref={focusRef} className={styles.slot} style={shift}>
                        <span className={styles.bubble} aria-hidden="true">
                          {started ? "이어서" : "시작"}
                        </span>
                        <PushLink href={href} className={styles.stone} data-state="now" aria-label={`${started ? "이어서" : "시작"}: ${p.title} · ${st.name}`}>
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            {STAR}
                          </svg>
                        </PushLink>
                        <span className={styles.stoneName}>{st.name}</span>
                      </li>
                    );
                  const isOpen = open === key;
                  return (
                    <li key={key} className={styles.slot} style={shift}>
                      <button
                        type="button"
                        className={styles.stone}
                        data-state={done ? "done" : "locked"}
                        aria-expanded={isOpen}
                        aria-label={`${st.name}: ${done ? "끝냄 · 다시 하기" : "아직"}`}
                        onClick={() => setOpen(isOpen ? null : key)}
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          {done ? CHECK : k === p.stages.length - 1 ? TROPHY : LOCK}
                        </svg>
                      </button>
                      <span className={styles.stoneName}>{st.name}</span>
                      {isOpen && (
                        <div className={styles.pop} role="status">
                          <b>{st.name}</b>
                          <span>{done ? "끝낸 돌이에요. 다시 하면 회독 +1" : "앞 돌부터 하는 게 순서예요"}</span>
                          <button type="button" className={styles.popButton} onClick={() => router.push(href)}>
                            {done ? "다시 하기" : "그래도 열기"}
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            </div>
          ))}
        {list.length > 0 && (
          <div className={styles.goal} data-done={(progress && !now) || undefined}>
            <span className={styles.trophy} aria-hidden="true">
              <svg viewBox="0 0 24 24">{TROPHY}</svg>
            </span>
            <b>{info.name} 범위 끝!</b>
          </div>
        )}
      </div>

      {picking && (
        <div className={styles.sheetBack} role="dialog" aria-modal="true" aria-label="과목 고르기" onClick={() => setPicking(false)}>
          <div className={styles.sheet} onClick={(e) => e.stopPropagation()}>
            {ORDER.map((id) => {
              const s = SUBJECTS.find((x) => x.id === id)!;
              const mine = packs.filter((p) => p.subject === id);
              return (
                <button key={id} type="button" className={styles.sheetRow} aria-pressed={subject === id} onClick={() => pick(id)}>
                  <i style={{ background: s.color }} aria-hidden="true" />
                  <b>{s.name}</b>
                  <span>{mine.length ? `${mine.length}단원 · 문제 ${mine.reduce((x, p) => x + p.questions, 0)}개` : "준비 중 · 곧 열려요"}</span>
                </button>
              );
            })}
            <div className={styles.sheetLinks}>
              <PushLink href="/notes" className={buttonClassName("flat")}>
                오답 노트
              </PushLink>
            </div>
          </div>
        </div>
      )}

      {adding && <MineSheet pack={adding} onClose={() => setAdding(null)} onAdded={() => router.refresh()} />}
    </section>
  );
}

/** ＋ 내 자료: a photo of notes or typed text goes onto this unit; the AI turns it into 핵심 정리 + 문제. */
function MineSheet({ pack, onClose, onAdded }: { pack: PackSummary; onClose: () => void; onAdded: () => void }) {
  const [text, setText] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function onFile(f: File | undefined) {
    if (!f) return;
    // shrink to ≤1600px JPEG so the upload stays small
    const bmp = await createImageBitmap(f);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    setImage(c.toDataURL("image/jpeg", 0.85));
  }

  async function send() {
    if (busy || (!text.trim() && !image)) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = (await (
        await fetch("/api/study/notes", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ packId: pack.id, text, image: image?.split(",")[1] }),
        })
      ).json()) as { ok: boolean; reason?: string; note?: { points: string[]; questions: unknown[] } };
      if (res.ok && res.note) {
        setMsg(`추가했어요! 핵심 ${res.note.points.length}줄 · 문제 ${res.note.questions.length}개가 이 단원 돌에 들어갔어요.`);
        setText("");
        setImage(null);
        onAdded();
      } else
        setMsg(
          res.reason === "setup"
            ? "관리자가 SQL(0020)을 아직 안 돌렸어요."
            : res.reason === "quota" || res.reason === "rate"
              ? "AI 한도가 잠깐 찼어요. 조금 뒤에 다시 눌러 주세요."
              : res.reason === "empty"
                ? "사진에서 글자를 못 읽었어요."
                : "못 올렸어요. 다시 눌러 주세요.",
        );
    } catch {
      setMsg("못 올렸어요. 다시 눌러 주세요.");
    }
    setBusy(false);
  }

  return (
    <div className={styles.sheetBack} role="dialog" aria-modal="true" aria-label="내 자료 추가" onClick={onClose}>
      <div className={`${styles.sheet} ${styles.mineSheet}`} onClick={(e) => e.stopPropagation()}>
        <b className={styles.mineTitle}>{pack.title}에 내 자료 추가</b>
        <p className={styles.mineSub}>오늘 학교 필기·선생님 강조·프린트를 찍거나 적어요. AI가 읽고 핵심 정리와 문제를 만들어 이 단원 돌에 넣어요.</p>
        <label className={buttonClassName("ghost")}>
          📷 {image ? "사진 바꾸기" : "필기 사진 찍기·고르기"}
          <input type="file" accept="image/*" hidden onChange={(e) => onFile(e.target.files?.[0])} />
        </label>
        {image && <img src={image} alt="올릴 사진" className={styles.minePreview} />}
        <textarea className={styles.mineText} value={text} onChange={(e) => setText(e.target.value)} placeholder="또는 여기에 적어요 (예: 쌤이 '반민 특위 실패 이유 3개' 서술형 낸대)" maxLength={6000} />
        {msg && (
          <p className={styles.mineSub} role="status">
            {msg}
          </p>
        )}
        <Button variant="primary" onClick={send} busy={busy} disabled={!text.trim() && !image}>
          {busy ? "AI가 읽는 중…" : "이 단원에 추가"}
        </Button>
      </div>
    </div>
  );
}

/** 내 돌다리 (AI 어시스턴트가 만든 벼락치기·문제 모음) + AI에게 부탁하는 입구. 진도는 기기·서버에서. */
function MyPaths({ projects, examDays }: { projects: ProjectSummary[]; examDays: number | null }) {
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
    <div className={styles.mine}>
      {examDays !== null && examDays >= 0 && examDays <= 7 && !projects.some((p) => p.title.includes("모의고사")) && (
        <PushLink href={"/teacher?q=" + encodeURIComponent("시험 직전 모의고사 만들어 줘")} className={styles.mineExam}>
          <b>🔥 시험 D-{examDays} · 직전 모드</b>
          <span>못 고친 오답 먼저 + 범위 전체에서 고르게 40문제로 모의고사 만들기</span>
        </PushLink>
      )}
      {projects.map((p) => {
        const left = p.deadline ? Math.ceil((Date.parse(p.deadline) - Date.parse(today)) / 86_400_000) : null;
        return (
          <div key={p.id} className={styles.mineCard} data-kind={p.kind}>
            <PushLink href={`/study/${p.id}`} className={styles.mineMain}>
              <span className={styles.mineTag}>
                {p.kind === "cram" ? "⚡ 벼락치기" : "🪨 문제 모음"}
                {left !== null ? ` · ${left < 0 ? "마감 지남" : left === 0 ? "오늘 마감" : `D-${left}`}` : ""}
              </span>
              <b>{p.title}</b>
              <span className={styles.mineBar} aria-label={`${pct[p.id] ?? 0}% 했어요`}>
                <i style={{ width: `${pct[p.id] ?? 0}%` }} />
              </span>
            </PushLink>
            <button type="button" className={styles.mineX} onClick={() => remove(p.id)} onBlur={() => setAsking(null)} aria-label={`${p.title} 지우기`}>
              {asking === p.id ? "지울까요?" : "✕"}
            </button>
          </div>
        );
      })}
      <PushLink href="/teacher" className={styles.mineAsk}>
        ✨ AI에게 부탁하기 <small>벼락치기 · 어려운 문제 · 사진 넣기 · 돌 다시 하기</small>
      </PushLink>
    </div>
  );
}
