"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/Button";
import { startGoogleLogin } from "@/lib/auth";
import { createBrowserSupabase } from "@/lib/supabase/client";
import styles from "./login.module.css";

export function LoginScreen({ initialError }: { initialError: boolean }) {
  const [failed, setFailed] = useState(initialError);
  const [busy, setBusy] = useState(false);
  const started = useRef(false);

  // Backing out of Google can restore this page from the back-forward cache with the button still busy.
  useEffect(() => {
    function onShow(e: PageTransitionEvent) {
      if (!e.persisted) return;
      started.current = false;
      setBusy(false);
    }
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  async function login() {
    if (started.current) return;
    started.current = true;
    setBusy(true);
    let result: { ok: boolean } = { ok: false };
    try {
      result = await startGoogleLogin(createBrowserSupabase(), window.location.origin);
    } catch {
      // Missing configuration: fall through to the error state instead of freezing.
    }
    if (!result.ok) {
      started.current = false;
      setBusy(false);
      setFailed(true);
    }
  }

  return (
    <main className={styles.screen}>
      <div className={styles.body}>
        <h1 className={styles.title}>
          경성을
          <br />
          명문고로
        </h1>
        <p className={styles.sub}>AI가 오늘 할 공부를 정해줘요.</p>
        {failed && (
          <p className={styles.error} role="alert">
            로그인을 마치지 못했어요. 다시 시도해 주세요.
          </p>
        )}
      </div>
      <div className={styles.actions}>
        <Button variant="ghost" className={styles.google} busy={busy} onClick={login}>
          <GoogleMark />
          {failed ? "다시 시도" : "구글로 계속하기"}
        </Button>
      </div>
    </main>
  );
}

function GoogleMark() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M22.5 12.3c0-.8-.1-1.5-.2-2.3H12v4.3h5.9a5 5 0 0 1-2.2 3.3v2.7h3.5c2.1-1.9 3.3-4.7 3.3-8z" />
      <path fill="#34A853" d="M12 23c3 0 5.5-1 7.2-2.7l-3.5-2.7c-1 .7-2.2 1-3.7 1-2.8 0-5.2-1.9-6.1-4.5H2.3v2.8A11 11 0 0 0 12 23z" />
      <path fill="#FBBC05" d="M5.9 14.1a6.6 6.6 0 0 1 0-4.2V7.1H2.3a11 11 0 0 0 0 9.8z" />
      <path fill="#EA4335" d="M12 5.4c1.6 0 3 .6 4.1 1.6l3.1-3.1A11 11 0 0 0 2.3 7.1l3.6 2.8C6.8 7.3 9.2 5.4 12 5.4z" />
    </svg>
  );
}
