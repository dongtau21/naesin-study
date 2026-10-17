"use client";

/** The build this page was loaded from (baked in at build time). */
export const LOADED_BUILD = process.env.NEXT_PUBLIC_BUILD_ID ?? "dev";

let studying = false;

/** Study screens call this so a new version never replaces the screen mid-problem. */
export function setStudying(on: boolean) {
  studying = on;
}

/**
 * Home-screen apps can keep an old version alive for days. When the app comes back, ask the server
 * which build it runs; if it is newer and the person isn't studying, reload into it.
 */
export async function checkForUpdate(loaded: string, reload: () => void): Promise<boolean> {
  if (studying) return false;
  try {
    const res = await fetch("/api/version", { cache: "no-store" });
    if (!res.ok) return false;
    const { build } = (await res.json()) as { build?: string };
    if (!build || build === loaded || studying) return false;
    reload();
    return true;
  } catch {
    return false;
  }
}
