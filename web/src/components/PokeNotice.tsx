"use client";

import { useEffect, useState } from "react";
import { PushLink } from "@/components/PushLink";
import styles from "./LiteNotice.module.css";

/** "○○이가 찌름": shown once when I open the app after a friend poked me (원 §11 찌르기). */
export function PokeNotice() {
  const [from, setFrom] = useState<string[]>([]);
  useEffect(() => {
    let alive = true;
    fetch("/api/friends/pokes")
      .then((r) => r.json())
      .then((r: { ok: boolean; from?: string[] }) => alive && r.ok && setFrom(r.from ?? []))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  if (!from.length) return null;
  const names = [...new Set(from)].join(", ");
  return (
    <div className={styles.notice} role="status">
      <p>
        <b>👉 {names}이(가) 찌름</b>
        너만 오늘 0분임. 돌 하나만 하고 자자.
      </p>
      <PushLink href="/" className={styles.action} onClick={() => setFrom([])}>
        할게
      </PushLink>
    </div>
  );
}
