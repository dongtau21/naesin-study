"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { loadPrefs } from "@/lib/prefs";
import { fetchStatus } from "@/lib/profile";
import { setSoundEnabled } from "@/lib/sound";
import { createBrowserSupabase } from "@/lib/supabase/client";

/**
 * When the app comes back to the foreground:
 * - an account the admin paused meanwhile goes to /waiting;
 * - settings changed on the other device (e.g. sound) are applied here too.
 */
export function StatusWatch() {
  const router = useRouter();

  useEffect(() => {
    async function check() {
      if (document.visibilityState !== "visible") return;
      const supabase = createBrowserSupabase();
      const [status, prefs] = await Promise.all([fetchStatus(supabase), loadPrefs(supabase)]);
      if (status === "pending" || status === "paused") {
        router.replace("/waiting");
        return;
      }
      setSoundEnabled(prefs.sound);
    }
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, [router]);

  return null;
}
