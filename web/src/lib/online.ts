"use client";

import { useEffect, useState } from "react";

/** True while the device has internet. A drop shorter than `graceMs` is ignored so the screen does not flicker. */
export function useOnline(graceMs = 1500): boolean {
  const [online, setOnline] = useState(true);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;

    function goOnline() {
      clearTimeout(timer);
      setOnline(true);
    }
    function goOffline() {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!navigator.onLine) setOnline(false);
      }, graceMs);
    }

    if (!navigator.onLine) goOffline();
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, [graceMs]);

  return online;
}
