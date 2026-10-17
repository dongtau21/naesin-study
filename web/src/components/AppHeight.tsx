"use client";

import { useEffect } from "react";

/**
 * iOS home-screen apps can report 100dvh as the full screen *including* the status bar, which makes every
 * screen a little taller than what's visible (you can drag it up under the clock). `--app-h` is the real
 * visible height; screens use it instead of 100dvh.
 */
export const APP_HEIGHT_SCRIPT = `document.documentElement.style.setProperty("--app-h", window.innerHeight + "px");`;

export function AppHeight() {
  useEffect(() => {
    const set = () => document.documentElement.style.setProperty("--app-h", `${window.innerHeight}px`);
    set();
    window.addEventListener("resize", set);
    window.addEventListener("orientationchange", set);
    return () => {
      window.removeEventListener("resize", set);
      window.removeEventListener("orientationchange", set);
    };
  }, []);
  return null;
}
