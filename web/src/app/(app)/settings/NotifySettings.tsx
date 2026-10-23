"use client";

import { useState } from "react";
import { DEFAULT_NOTIFY, NOTIFY_LEVELS, type NotifyLevel, type NotifyPrefs } from "@/lib/notify";
import { pushSupport, subscribePush, unsubscribePush, type SubscribeResult } from "@/lib/pushClient";
import styles from "./settings.module.css";

const SAMPLE: Record<NotifyLevel, string> = {
  mild: "오늘 돌 4개 남았어요. 하나만 먼저 해요",
  spicy: "오늘 돌 4개. 아직 하나도 안 했다",
  wild: "돌 4개 그대로임. 오늘도 쇼츠 보는 날이야?",
};

const WHY: Record<Exclude<SubscribeResult, "ok">, string> = {
  denied: "알림 권한이 꺼져 있어요. 기기 설정 → 알림에서 이 앱을 허용해 주세요.",
  "ios-home": "아이폰·아이패드는 Safari 공유 버튼 → '홈 화면에 추가'로 깐 앱에서만 알림이 와요. 홈 화면 앱으로 열어서 다시 켜 주세요.",
  unsupported: "이 브라우저는 알림을 못 받아요. 크롬이나 홈 화면 앱에서 켜 주세요.",
  setup: "아직 준비가 안 됐어요. 관리자가 Supabase에서 SQL 0026을 실행하면 켤 수 있어요.",
  failed: "켜지 못했어요. 인터넷을 확인하고 다시 시도해 주세요.",
};

/** 설정 → 알림: 켜기 · 맛 · 수업 시간 · 시험 알림 (기획 2026-10-17) */
export function NotifySettings({ initial, onSave }: { initial: NotifyPrefs | undefined; onSave: (n: NotifyPrefs) => Promise<boolean> }) {
  const [n, setN] = useState<NotifyPrefs>(initial ?? DEFAULT_NOTIFY);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);

  async function save(next: NotifyPrefs) {
    setN(next);
    if (!(await onSave(next))) setMsg({ text: "저장하지 못했어요. 다시 시도해 주세요.", bad: true });
  }

  async function toggle() {
    if (busy) return;
    setMsg(null);
    if (n.on) {
      setBusy(true);
      await unsubscribePush();
      await save({ ...n, on: false });
      setBusy(false);
      return;
    }
    setBusy(true);
    const r = await subscribePush();
    if (r === "ok") {
      await save({ ...n, on: true });
      setMsg({ text: "켰어요. 아래 '시험 알림 보내기'로 잘 오는지 확인해 봐요." });
    } else setMsg({ text: WHY[r], bad: true });
    setBusy(false);
  }

  async function test() {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = (await (await fetch("/api/push/test", { method: "POST" })).json()) as { ok: boolean; reason?: string };
      setMsg(r.ok ? { text: "보냈어요! 몇 초 안에 와요." } : { text: r.reason === "nodevice" ? "이 기기가 등록이 안 됐어요. 알림을 껐다 다시 켜 주세요." : r.reason === "setup" ? WHY.setup : "보내지 못했어요. 다시 시도해 주세요.", bad: true });
    } catch {
      setMsg({ text: "보내지 못했어요. 인터넷을 확인해 주세요.", bad: true });
    }
    setBusy(false);
  }

  const iosHint = !n.on && pushSupport() === "ios-home";

  return (
    <section className={styles.group} aria-labelledby="g-notify">
      <h2 id="g-notify" className={styles.groupTitle}>
        알림
      </h2>
      <div className={styles.rows}>
        <div className={styles.row}>
          <span id="notify-label">공부 독촉 알림</span>
          <button type="button" role="switch" aria-checked={n.on} aria-labelledby="notify-label" className={styles.switch} onClick={toggle} disabled={busy}>
            <i />
          </button>
        </div>
        {n.on && (
          <>
            <div className={styles.row}>
              <span>맛</span>
              <div className={styles.seg} role="radiogroup" aria-label="알림 맛">
                {NOTIFY_LEVELS.map((l) => (
                  <button key={l.id} type="button" role="radio" aria-checked={n.level === l.id} onClick={() => save({ ...n, level: l.id })}>
                    {l.name}
                  </button>
                ))}
              </div>
            </div>
            <div className={styles.row}>
              <span className={styles.nowrap}>수업 시간</span>
              <span className={styles.times}>
                <input type="time" aria-label="수업 시작" value={n.classFrom} onChange={(e) => e.target.value && save({ ...n, classFrom: e.target.value })} />
                <span aria-hidden="true">~</span>
                <input type="time" aria-label="수업 끝" value={n.classTo} onChange={(e) => e.target.value && save({ ...n, classTo: e.target.value })} />
              </span>
            </div>
            <button type="button" className={styles.rowButton} onClick={test} disabled={busy}>
              <span>시험 알림 보내기</span>
              <span className={styles.value}>지금 한 번</span>
            </button>
          </>
        )}
      </div>
      <p className={styles.hint}>
        {n.on ? `예: "${SAMPLE[n.level]}" — 하루 최대 8개, 밤 11시~아침 7시와 평일 수업 시간엔 안 보내요. 그날 공부를 시작하면 독촉은 멈춰요.` : "학교 끝나고 오늘 할 돌이 남아 있으면 알려 줘요. 대결 상대가 앞서거나 1회독이 밀려도요."}
      </p>
      {iosHint && <p className={styles.hint}>{WHY["ios-home"]}</p>}
      {msg && (
        <p className={msg.bad ? styles.error : styles.hint} role={msg.bad ? "alert" : "status"}>
          {msg.text}
        </p>
      )}
    </section>
  );
}
