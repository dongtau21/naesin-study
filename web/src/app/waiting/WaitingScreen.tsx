"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { fetchStatus } from "@/lib/profile";
import { createBrowserSupabase } from "@/lib/supabase/client";
import styles from "./waiting.module.css";

export function WaitingScreen() {
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);
  const [logoutFailed, setLogoutFailed] = useState(false);

  useEffect(() => {
    async function check() {
      if (document.visibilityState !== "visible") return;
      if ((await fetchStatus(createBrowserSupabase())) === "approved") {
        router.refresh();
        router.replace("/");
      }
    }
    document.addEventListener("visibilitychange", check);
    const timer = window.setInterval(check, 10_000);
    return () => {
      document.removeEventListener("visibilitychange", check);
      window.clearInterval(timer);
    };
  }, [router]);

  async function logout() {
    if (leaving) return;
    setLeaving(true);
    setLogoutFailed(false);
    const { error } = await createBrowserSupabase().auth.signOut();
    if (error) {
      setLeaving(false);
      setLogoutFailed(true);
      return;
    }
    router.replace("/login");
  }

  return (
    <main className={styles.screen}>
      <div className={styles.body}>
        <h1 className={styles.title}>
          관리자가
          <br />
          확인 중이에요
        </h1>
        <p className={styles.sub}>승인되면 바로 시작할 수 있어요.</p>
        {logoutFailed && (
          <p className={styles.error} role="alert">
            로그아웃하지 못했어요. 다시 시도해 주세요.
          </p>
        )}
      </div>
      <div className={styles.actions}>
        <button type="button" className={styles.link} onClick={logout} disabled={leaving}>
          로그아웃
        </button>
      </div>
    </main>
  );
}
