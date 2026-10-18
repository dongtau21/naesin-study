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

export function ExamScreen({ today, initialPage = 1, initial = null }: { today: string; initialPage?: 1 | 2; initial?: Initial | null }) {
  const router = useRouter();
  const [page, setPage] = useState<1 | 2>(initialPage);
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

  async function save() {
    if (!name || !dateOk || picked.length === 0 || sending.current) return;
    sending.current = true;
    setBusy(true);
    setFailed(false);
    const subjects = SUBJECTS.filter((s) => picked.includes(s.id)).map((s) => ({ subject: s.id, range: ranges[s.id]?.trim() ?? "" }));
    const res = await postJson<{ ok: boolean }>("/api/setup/exam", { name, date, subjects });
    if (res.ok) {
      router.refresh();
      goForward(router, "/setup/done");
      return;
    }
    sending.current = false;
    setBusy(false);
    setFailed(true);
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
      action={{ label: "다 골랐어요", onClick: save, disabled: picked.length === 0, busy }}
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
                placeholder="범위 (모르면 비워두기) 예: 3과~5과"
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
