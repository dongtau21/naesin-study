"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { Button } from "@/components/Button";
import { PushLink } from "@/components/PushLink";
import { SetupFrame } from "@/components/SetupFrame";
import { goForward } from "@/lib/nav";
import { DAY_NAMES, DAYS, type Day, type Slot } from "@/lib/schedule";
import { aiMessage, postJson, SAVE_FAILED } from "@/lib/setupClient";
import styles from "../setup.module.css";
import own from "./schedule.module.css";

const EXAMPLE = "학교 8시~4시 반. 월수금 영어학원 6~10시, 화목 과학학원 7~10시. 12시쯤 자고 토요일은 쉼.";

const MESSAGES: Record<string, string> = {
  empty: "요일과 시간을 넣어서 다시 적어 주세요.",
  nokey: "AI 열쇠부터 연결해 주세요.",
  length: "2000자까지 적을 수 있어요.",
};

const KIND_COLOR: Record<Slot["kind"], string> = {
  school: "#CED4DA",
  academy: "#FF9600",
  self: "#1CB0F6",
  sleep: "#AFAFAF",
  other: "#CE82FF",
};

export function ScheduleScreen({ initialText = "", initialSlots = null }: { initialText?: string; initialSlots?: Slot[] | null } = {}) {
  const router = useRouter();
  const [text, setText] = useState(initialText);
  const [slots, setSlots] = useState<Slot[] | null>(initialSlots);
  const [day, setDay] = useState<Day>("mon");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsKey, setNeedsKey] = useState(false);
  const sending = useRef(false);

  const daysWithSlots = useMemo(() => (slots ? DAYS.filter((d) => slots.some((s) => s.day === d)) : []), [slots]);

  async function organize() {
    if (!text.trim() || sending.current) return;
    sending.current = true;
    setBusy(true);
    setError(null);
    const res = await postJson<{ ok: boolean; reason?: string; slots?: Slot[] }>("/api/setup/schedule", { text });
    sending.current = false;
    setBusy(false);
    if (res.ok && res.slots) {
      setSlots(res.slots);
      setDay(res.slots[0]?.day ?? "mon");
      return;
    }
    setNeedsKey(res.reason === "nokey" || res.reason === "invalid");
    setError(MESSAGES[res.reason ?? ""] ?? aiMessage(res.reason));
  }

  async function save() {
    if (!slots || sending.current) return;
    sending.current = true;
    setBusy(true);
    setError(null);
    const res = await postJson<{ ok: boolean }>("/api/setup/schedule", { raw: text, slots }, "PUT");
    if (res.ok) {
      goForward(router, "/setup/exam");
      return;
    }
    sending.current = false;
    setBusy(false);
    setError(SAVE_FAILED);
  }

  const title = (
    <>
      하루 일과를
      <br />
      한 번에 다 적어주세요
    </>
  );

  if (!slots) {
    return (
      <SetupFrame step="schedule" title={title} action={{ label: "AI로 정리하기", onClick: organize, disabled: !text.trim(), busy }}>
        <p className={styles.lead}>귀찮아도 한 번만요. AI가 요일별 시간표로 정리하고 알림 시간도 맞춰요.</p>
        <div className={styles.field}>
          <label className={styles.label} htmlFor="schedule-text">
            하루 일과
          </label>
          <textarea
            id="schedule-text"
            className={styles.textarea}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={EXAMPLE}
            maxLength={2000}
          />
        </div>
        {error && (
          <p className={`${styles.message} ${styles.error}`} role="alert">
            {error}
          </p>
        )}
        {needsKey && (
          <PushLink href="/setup/key" className={styles.inlineLink}>
            키 다시 연결하기
          </PushLink>
        )}
      </SetupFrame>
    );
  }

  return (
    <SetupFrame
      step="schedule"
      title={
        <>
          이렇게
          <br />
          정리했어요
        </>
      }
      action={{ label: "이대로 할게요", onClick: save, busy }}
      secondary={
        <Button variant="ghost" onClick={() => setSlots(null)}>
          다시 적기
        </Button>
      }
    >
      <div className={own.tabs} role="tablist" aria-label="요일">
        {DAYS.map((d) => (
          <button
            key={d}
            type="button"
            role="tab"
            aria-selected={day === d}
            className={own.tab}
            data-empty={!daysWithSlots.includes(d) || undefined}
            onClick={() => setDay(d)}
          >
            {DAY_NAMES[d]}
          </button>
        ))}
      </div>
      <ul className={own.list} role="tabpanel" aria-label={`${DAY_NAMES[day]}요일`}>
        {slots
          .filter((s) => s.day === day)
          .map((s, i) => (
            <li key={`${i}-${s.start}`} className={own.row}>
              <i style={{ background: KIND_COLOR[s.kind] }} aria-hidden="true" />
              <span className={own.time}>{s.kind === "sleep" ? s.start : `${s.start} – ${s.end}`}</span>
              <span className={own.label}>{s.label}</span>
            </li>
          ))}
        {!slots.some((s) => s.day === day) && <li className={own.none}>이날은 일정이 없어요.</li>}
      </ul>
      {error && (
        <p className={`${styles.message} ${styles.error}`} role="alert">
          {error}
        </p>
      )}
    </SetupFrame>
  );
}
