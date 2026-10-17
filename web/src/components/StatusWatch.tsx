"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { fetchStatus } from "@/lib/profile";
import { createBrowserSupabase } from "@/lib/supabase/client";

/** If the admin pauses an account while the app sits open, send it to /waiting when the app comes back. */
export function StatusWatch() {
  const router = useRouter();

  useEffect(() => {
    async function check() {
      if (document.visibilityState !== "visible") return;
      const status = await fetchStatus(createBrowserSupabase());
      if (status === "pending" || status === "paused") router.replace("/waiting");
    }
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, [router]);

  return null;
}
