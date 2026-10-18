"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { SetupFrame } from "@/components/SetupFrame";
import { goForward } from "@/lib/nav";
import { dday, EXAM_NAMES, SUBJECTS, type ExamName, type SubjectId } from "@/lib/setup";
import { postJson, SAVE_FAILED } from "@/lib/setupClient";
import styles from "../setup.module.css";
import own from "./exam.module.css";

type Initial = { name: string; date: string; subjects: { subject: string; range: string | null }[] };
/** the exam most friends in my school/grade registered (0013 group_exam) */
export type SharedExam = { name: string; exam_date: string; subjects: { subject: string; range: string | null }[]; friends: number };

export function ExamScreen({
  today,
  initialPage = 1,
  initial = null,
  shared = null,
}: {
  today: string;
  initialPage?: 0 | 1 | 2;
  initial?: Initial | null;
  shared?: SharedExam | null;
}) {
  const router = useRouter();
  const offer = shared && shared.exam_date >= today && EXAM_NAMES.includes(shared.name as ExamName) ? shared : null;
  // a friend already registered this exam → offer it first (only when I have none yet)
  const [page, setPage] = useState<0 | 1 | 2>(offer && !initial && initialPage === 1 ? 0 : initialPage);
  const [name, setName] = useState<ExamName | null>((initial?.name as ExamName | undefined) ?? null);
  const [date, setDate] = useState(initial?.date ?? "");
  const [picked, setPicked] = useState<SubjectId[]>(() => (initial?.subjects ?? []).map((s) => s.subject as SubjectId));
  const [ranges, setRanges] = useState<Partial<Record<SubjectId, string>>>(() =>
    Object.fromEntries((initial?.subjects ?? []).map((s) => [s.subject, s.range ?? ""])),
  );
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const sending = useRef(false);

  const dateOk = date !== "" && date >= today;
  const left = dateOk ? dday(date, new Date()) : null;

  function toggle(id: SubjectId) {
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  }

  async function save(from?: SharedExam) {
    const n = from ? (from.name as ExamName) : name;
    const d = from ? from.exam_date : date;
    if (!n || !d || d < today || sending.current) return;
    const subjects = from
      ? SUBJECTS.filter((s) => from.subjects.some((x) => x.subject === s.id)).map((s) => ({ subject: s.id, range: from.subjects.find((x) => x.subject === s.id)?.range?.trim() ?? "" }))
      : SUBJECTS.filter((s) => picked.includes(s.id)).map((s) => ({ subject: s.id, range: ranges[s.id]?.trim() ?? "" }));
    if (subjects.length === 0) return;
    sending.current = true;
    setBusy(true);
    setFailed(false);
    const res = await postJson<{ ok: boolean }>("/api/setup/exam", { name: n, date: d, subjects });
    if (res.ok) {
      router.refresh();
      goForward(router, "/setup/done");
      return;
    }
    sending.current = false;
    setBusy(false);
    setFailed(true);
  }

  if (page === 0 && offer) {
    const left = dday(offer.exam_date, new Date());
    const [, m, dd] = offer.exam_date.split("-").map(Number);
    return (
      <SetupFrame
        step="exam"
        title={
          <>
            친구들이 등록한
            <br />
            시험이 있어요
          </>
        }
        action={{ label: "이대로 쓸래요", onClick: () => save(offer), busy }}
        secondary={
          <button
            type="button"
            className={own.manual}
            onClick={() => {
              // start from the friends' exam, change what's different
              setName(offer.name as ExamName);
              setDate(offer.exam_date);
              setPicked(offer.subjects.map((s) => s.subject as SubjectId).filter((id) => SUBJECTS.some((s) => s.id === id)));
              setRanges(Object.fromEntries(offer.subjects.map((s) => [s.subject, s.range ?? ""])));
              setPage(1);
            }}
          >
            고쳐서 쓸게요
          </button>
        }
      >
        <div className={own.shared}>
          <b>{offer.name}</b>
          <span>
            {m}월 {dd}일 · {left === 0 ? "D-day" : `D-${left}`} · 친구 {offer.friends}명이 등록
          </span>
          <ul>
            {offer.subjects.map((s) => {
              const info = SUBJECTS.find((x) => x.id === s.subject);
              return info ? (
                <li key={s.subject}>
                  <i style={{ background: info.color }} aria-hidden="true" />
                  {info.name}
                  {s.range ? <small> · {s.range}</small> : null}
                </li>
              ) : null;
            })}
          </ul>
        </div>
        {failed && (
          <p className={`${styles.message} ${styles.error}`} role="alert">
            {SAVE_FAILED}
          </p>
        )}
      </SetupFrame>
    );
  }

  if (page === 1) {
    return (
      <SetupFrame
        step="exam"
        title={
          <>
            이번 시험은
            <br />
            언제예요?
          </>
        }
        action={{ label: "다음", onClick: () => setPage(2), disabled: !name || !dateOk }}
      >
        <div className={own.options} role="group" aria-label="시험">
          {EXAM_NAMES.map((n) => (
            <button key={n} type="button" className={own.option} aria-pressed={name === n} onClick={() => setName(n)}>
              {n}
            </button>
          ))}
        </div>
        <div className={styles.field}>
          <label className={styles.label} htmlFor="exam-date">
            시험 첫날
          </label>
          <input id="exam-date" className={styles.input} type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} />
          {left !== null && <span className={own.dday}>{left === 0 ? "D-day" : `D-${left}`}</span>}
        </div>
        {date !== "" && !dateOk && (
          <p className={`${styles.message} ${styles.error}`} role="alert">
            오늘 이후 날짜를 골라 주세요.
          </p>
        )}
      </SetupFrame>
    );
  }

  return (
    <SetupFrame
      step="exam"
      title={
        <>
          어떤 과목을
          <br />
          준비해요?
        </>
      }
      action={{ label: "다 골랐어요", onClick: () => save(), disabled: picked.length === 0, busy }}
      onBack={() => setPage(1)}
    >
      <div className={own.subjects} role="group" aria-label="과목">
        {SUBJECTS.map((s) => (
          <div key={s.id} className={own.subject}>
            <button type="button" className={own.option} aria-pressed={picked.includes(s.id)} onClick={() => toggle(s.id)}>
              <i style={{ background: s.color }} aria-hidden="true" />
              {s.name}
            </button>
            {picked.includes(s.id) && (
              <input
                className={styles.input}
                aria-label={`${s.name} 범위`}
                placeholder="범위 쪽 예: 24~40쪽, 52~60쪽 (모르면 비워두기)"
                maxLength={500}
                value={ranges[s.id] ?? ""}
                onChange={(e) => setRanges((r) => ({ ...r, [s.id]: e.target.value }))}
              />
            )}
          </div>
        ))}
      </div>
      {failed && (
        <p className={`${styles.message} ${styles.error}`} role="alert">
          {SAVE_FAILED}
        </p>
      )}
    </SetupFrame>
  );
}
