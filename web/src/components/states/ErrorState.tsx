"use client";

import { Button } from "@/components/Button";
import styles from "./states.module.css";

export function ErrorState({
  title = "불러오지 못했어요",
  body = "잠시 후 다시 시도해 주세요.",
  onRetry,
}: {
  title?: string;
  body?: string;
  onRetry: () => void;
}) {
  return (
    <section className={styles.state}>
      <div className={styles.text}>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.body}>{body}</p>
      </div>
      <div className={styles.action}>
        <Button variant="ghost" onClick={onRetry}>
          다시 시도
        </Button>
      </div>
    </section>
  );
}
