// Client side of long AI jobs (reading, making questions): what to do when one step fails.

/** A dropped answer (screen off, slow AI) is retried quietly this many times before the screen says so. */
export const QUIET_RETRIES = 2;
/** "rate" (Google's per-minute limit): wait this long, then go on by itself. */
export const RATE_WAIT_MS = 30_000;

export type StepFailure = "retry" | "rate" | "stop";

/** null reason = the request itself never came back (network, screen turned off). */
export function onFailure(reason: string | null | undefined, retriesSoFar: number): StepFailure {
  if (reason === "rate") return "rate";
  if ((!reason || reason === "failed") && retriesSoFar < QUIET_RETRIES) return "retry";
  return "stop";
}

/** Resolve when the page is visible again (a phone with its screen off can't reach the server). */
export function whenVisible(): Promise<void> {
  if (typeof document === "undefined" || document.visibilityState === "visible") return Promise.resolve();
  return new Promise((res) => {
    const on = () => {
      if (document.visibilityState !== "visible") return;
      document.removeEventListener("visibilitychange", on);
      res();
    };
    document.addEventListener("visibilitychange", on);
  });
}
