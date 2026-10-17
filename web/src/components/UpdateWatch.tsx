"use client";

import { useEffect } from "react";
import { checkForUpdate, LOADED_BUILD } from "@/lib/update";

/** On returning to the app, switch to a newer version if one was deployed (the splash shows during reload). */
export function UpdateWatch() {
  useEffect(() => {
    function onShow() {
      if (document.visibilityState !== "visible") return;
      void checkForUpdate(LOADED_BUILD, () => {
        try {
          sessionStorage.removeItem("splash-shown");
        } catch {}
        window.location.reload();
      });
    }
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, []);
  return null;
}
