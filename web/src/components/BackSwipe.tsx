"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { goBack } from "@/lib/nav";
import { EDGE, isBackSwipe } from "@/lib/swipe";

/** On pushed screens: drag from the left edge to go back. */
export function BackSwipe() {
  const router = useRouter();

  useEffect(() => {
    let start: { x: number; y: number } | null = null;

    function onStart(e: TouchEvent) {
      const t = e.touches[0];
      start = t && t.clientX <= EDGE ? { x: t.clientX, y: t.clientY } : null;
    }
    function onEnd(e: TouchEvent) {
      const t = e.changedTouches[0];
      if (start && t && isBackSwipe(start, { x: t.clientX, y: t.clientY })) goBack(router);
      start = null;
    }

    document.addEventListener("touchstart", onStart, { passive: true });
    document.addEventListener("touchend", onEnd, { passive: true });
    return () => {
      document.removeEventListener("touchstart", onStart);
      document.removeEventListener("touchend", onEnd);
    };
  }, [router]);

  return null;
}
