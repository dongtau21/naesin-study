"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/Button";
import { useOnline } from "@/lib/online";
import styles from "./states.module.css";

/** Covers the whole app while offline; whatever was on screen underneath stays as it was. */
export function OfflineCover() {
  const online = useOnline();
  const [, recheck] = useState(0);

  // Keep keyboard and screen reader focus on the cover; the app underneath stays as it was.
  useEffect(() => {
    const app = document.querySelector("[data-app-content]");
    app?.toggleAttribute("inert", !online);
    return () => app?.removeAttribute("inert");
  }, [online]);

  if (online) return null;

  return (
    <OfflineView
      onRetry={() => {
        if (navigator.onLine) window.dispatchEvent(new Event("online"));
        recheck((n) => n + 1);
      }}
    />
  );
}

export function OfflineView({ onRetry }: { onRetry: () => void }) {
  return (
    <div className={styles.cover} role="alertdialog" aria-modal="true" aria-labelledby="offline-title">
      <section className={styles.state}>
        <div className={styles.text}>
          <h1 id="offline-title" className={styles.title}>
            인터넷 연결해주세요
          </h1>
          <p className={styles.body}>연결되면 하던 곳에서 이어서 할 수 있어요.</p>
        </div>
        <div className={styles.action}>
          <Button variant="ghost" onClick={onRetry}>
            다시 시도
          </Button>
        </div>
      </section>
    </div>
  );
}
