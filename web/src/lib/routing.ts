export type ProfileState =
  | { signedIn: false }
  | {
      signedIn: true;
      school: string | null;
      grade: 1 | 2 | 3 | null;
      /** "unknown" = the profile could not be read (database hiccup). Treated like pending. */
      status: "pending" | "approved" | "paused" | "unknown";
    };

const ALWAYS_OPEN = ["/auth/callback", "/api/version", "/privacy", "/api/push/tick", "/sw.js"];
/** Screen gallery for design checks; never reachable without login in production. */
const DEV_OPEN = ["/dev/screens"];
const GATE_PAGES = ["/login", "/onboarding/school", "/waiting"];

/** Where this person must go instead of `path`, or null to stay. */
export function routeFor(state: ProfileState, path: string): string | null {
  if (ALWAYS_OPEN.includes(path)) return null;
  if (process.env.NODE_ENV !== "production" && DEV_OPEN.includes(path)) return null;

  const target = targetFor(state);
  if (target) return path === target ? null : target;

  return GATE_PAGES.includes(path) ? "/" : null;
}

function targetFor(state: ProfileState): string | null {
  if (!state.signedIn) return "/login";
  if (state.status === "unknown") return "/waiting";
  if (!state.school || !state.grade) return "/onboarding/school";
  if (state.status !== "approved") return "/waiting";
  return null;
}
