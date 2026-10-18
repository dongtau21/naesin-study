"use client";

import { useRouter } from "next/navigation";
import { goBack } from "@/lib/nav";
import styles from "../settings/settings.module.css";

export function LibraryHeader() {
  const router = useRouter();
  return (
    <header className={styles.header} style={{ padding: "8px 16px 0" }}>
      <button type="button" className={styles.back} aria-label="뒤로" onClick={() => goBack(router)}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" d="M15 5l-7 7 7 7" />
        </svg>
      </button>
      <h1 className={styles.title}>자료함</h1>
    </header>
  );
}
