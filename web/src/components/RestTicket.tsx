"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { REST_BLOCK_TEXT, type RestBlock } from "@/lib/rest";
import styles from "./RestTicket.module.css";

export type RestState = { today: boolean; free: number; extra: number; total: number; block: RestBlock };

/** 휴식권 상태 (서버). 바뀌면 다시 읽게 `reload` */
export function useRestState(): [RestState | null, (s: RestState) => void] {
  const [state, setState] = useState<RestState | null>(null);
  useEffect(() => {
    let live = true;
    fetch("/api/rest", { cache: "no-store" })
      .then((r) => r.json())
      .then((r: { ok?: boolean } & RestState) => {
        if (live && r?.ok) setState({ today: r.today, free: r.free, extra: r.extra, total: r.total, block: r.block });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return [state, setState];
}

export async function postRest(action: "use" | "cancel"): Promise<{ ok: boolean; state?: Partial<RestState>; reason?: string }> {
  try {
    const r = (await (await fetch("/api/rest", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action }) })).json()) as { ok: boolean; reason?: string } & Partial<RestState>;
    return r.ok ? { ok: true, state: { today: r.today, free: r.free, extra: r.extra, total: r.total, block: r.today ? "used" : null } } : { ok: false, reason: r.reason };
  } catch {
    return { ok: false, reason: "failed" };
  }
}

const TICKET = (
  <svg viewBox="0 0 32 24" aria-hidden="true">
    <path d="M3 4h26v5a3 3 0 0 0 0 6v5H3v-5a3 3 0 0 0 0-6z" fill="#1cb0f6" />
    <path d="M20 5v14" stroke="#bfeaff" strokeWidth="1.6" strokeDasharray="2 2" />
    <path d="M10 9.5l1.4 2.8 3 .4-2.2 2.1.5 3-2.7-1.4-2.7 1.4.5-3-2.2-2.1 3-.4z" fill="#fff" />
  </svg>
);

/**
 * 휴식권 A: 오늘 할 일 맨 아래 점선 한 줄 → 확인 시트 (두 번 눌러야 써서 남발 X).
 * 쓴 날은 위에 '오늘은 쉬는 날' 카드 + '조금이라도 할래'(취소).
 */
export function RestRow({ state, left, streak, onChange }: { state: RestState | null; left: number; streak: number | null; onChange: (s: RestState) => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!state || state.today) return null;
  const blocked = state.block && state.block !== "used" ? REST_BLOCK_TEXT[state.block] : null;

  async function use() {
    setBusy(true);
    const r = await postRest("use");
    setBusy(false);
    if (!r.ok) return setError(r.reason && r.reason in REST_BLOCK_TEXT ? REST_BLOCK_TEXT[r.reason as keyof typeof REST_BLOCK_TEXT] : "저장하지 못했어요. 다시 눌러 주세요.");
    onChange({ ...state!, ...r.state, today: true } as RestState);
    setOpen(false);
  }

  const sheet = open && (
    <div className={styles.backdrop} role="dialog" aria-modal="true" aria-label="휴식권 쓰기" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
      <div className={styles.sheet}>
        <b className={styles.sheetTitle}>
          <span className={styles.ticketIcon}>{TICKET}</span> 휴식권 쓸까요?
        </b>
        <p className={styles.sheetBody}>
          오늘 남은 {left > 0 ? `${left}돌은` : "돌은"} <b>내일로</b> 넘어가고,{streak ? <> 🔥 <b>{streak}일 연속</b>은</> : " 🔥 연속일은"} 그대로예요.
          <br />
          {state.free > 0 ? `이번 달 무료 ${state.free}장 중 1장을 써요.` : `산 휴식권 ${state.extra}장 중 1장을 써요.`}
        </p>
        <p className={styles.sheetNote}>시험 D-7부터는 못 써요 · 오늘 알림도 쉬어요</p>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <button type="button" className={styles.primary} onClick={use} disabled={busy}>
          {busy ? "쓰는 중…" : "오늘은 쉴게"}
        </button>
        <button type="button" className={styles.secondary} onClick={() => setOpen(false)}>
          조금이라도 할래
        </button>
      </div>
    </div>
  );

  return (
    <>
      <button type="button" className={styles.row} onClick={() => (setError(null), setOpen(true))} disabled={!!blocked}>
        <span className={styles.ticketIcon}>{TICKET}</span>
        <span className={styles.rowText}>
          <b>오늘은 쉬기</b>
          <small>{blocked ?? `이번 달 ${state.total}장 남음${state.extra ? ` (산 것 ${state.extra}장 포함)` : ""}`}</small>
        </span>
        {!blocked && <span className={styles.chip}>쓰기</span>}
      </button>
      {sheet && (typeof document === "undefined" ? sheet : createPortal(sheet, document.body))}
    </>
  );
}

/** 휴식권 쓴 날: 오늘 할 일 맨 위 카드 */
export function RestDayCard({ state, onChange }: { state: RestState | null; onChange: (s: RestState) => void }) {
  const [busy, setBusy] = useState(false);
  if (!state?.today) return null;
  async function cancel() {
    setBusy(true);
    const r = await postRest("cancel");
    setBusy(false);
    if (r.ok) onChange({ ...state!, ...r.state, today: false, block: null } as RestState);
  }
  return (
    <div className={styles.day}>
      <span className={styles.dayIcon}>{TICKET}</span>
      <div className={styles.dayText}>
        <b>오늘은 쉬는 날</b>
        <span>🔥 연속일은 지켜졌어요 · 남은 돌은 내일 목록으로 넘어가요</span>
      </div>
      <button type="button" className={styles.dayUndo} onClick={cancel} disabled={busy}>
        취소
      </button>
    </div>
  );
}
