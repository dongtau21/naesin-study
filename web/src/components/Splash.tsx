"use client";

import { useEffect, useState } from "react";
import { LoadingDots } from "./LoadingDots";
import styles from "./Splash.module.css";

const SHOW_MS = 1200;
const FADE_MS = 300;
const KEY = "splash-shown";

function shownThisLaunch() {
  try {
    return sessionStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

/** The launch screen: white with three blue dots for 1.2s, once per app launch. */
export function Splash() {
  // Server and first client render agree on "show" (no hydration mismatch); the effect decides.
  const [phase, setPhase] = useState<"show" | "fade" | "gone">("show");

  useEffect(() => {
    if (shownThisLaunch()) {
      const skip = setTimeout(() => setPhase("gone"), 0);
      return () => clearTimeout(skip);
    }
    try {
      sessionStorage.setItem(KEY, "1");
    } catch {
      // Private mode: show it every time, harmless.
    }
    const fade = setTimeout(() => setPhase("fade"), SHOW_MS);
    const gone = setTimeout(() => setPhase("gone"), SHOW_MS + FADE_MS);
    return () => {
      clearTimeout(fade);
      clearTimeout(gone);
    };
  }, []);

  if (phase === "gone") return null;
  return (
    <div className={phase === "fade" ? `${styles.splash} ${styles.fade}` : styles.splash} data-testid="splash" aria-hidden="true">
      <LoadingDots />
    </div>
  );
}
