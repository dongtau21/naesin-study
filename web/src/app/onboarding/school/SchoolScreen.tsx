"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button } from "@/components/Button";
import { useKeyboardInset } from "@/lib/keyboard";
import { SCHOOL_MAX, saveSchool, type Grade } from "@/lib/profile";
import { createBrowserSupabase } from "@/lib/supabase/client";
import styles from "../onboarding.module.css";

const GRADES: Grade[] = [1, 2, 3];

export function SchoolScreen() {
  const router = useRouter();
  const [school, setSchool] = useState("경성고");
  const [grade, setGrade] = useState<Grade | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const sending = useRef(false);
  useKeyboardInset();

  const ready = school.trim() !== "" && grade !== null;

  async function next() {
    if (!ready || sending.current) return;
    sending.current = true;
    setBusy(true);
    setFailed(false);
    const result = await saveSchool(createBrowserSupabase(), { school, grade });
    if (result.ok) {
      router.refresh();
      router.replace("/");
      return;
    }
    sending.current = false;
    setBusy(false);
    setFailed(true);
  }

  return (
    <main className={styles.screen}>
      <div className={styles.body}>
        <h1 className={styles.question}>
          어느 학교
          <br />
          몇 학년이에요?
        </h1>
        <label className={styles.label} htmlFor="school">
          학교
        </label>
        <input
          id="school"
          className={styles.input}
          value={school}
          onChange={(e) => setSchool(e.target.value)}
          autoComplete="off"
          maxLength={SCHOOL_MAX}
          enterKeyHint="done"
        />
        <div className={styles.options} role="group" aria-label="학년">
          {GRADES.map((g) => (
            <button key={g} type="button" className={styles.option} aria-pressed={grade === g} onClick={() => setGrade(g)}>
              {g}학년
            </button>
          ))}
        </div>
        {failed && (
          <p className={styles.error} role="alert">
            저장하지 못했어요. 다시 시도해 주세요.
          </p>
        )}
      </div>
      <div className={styles.actions}>
        <Button variant="primary" disabled={!ready} busy={busy} onClick={next}>
          다음
        </Button>
      </div>
    </main>
  );
}
