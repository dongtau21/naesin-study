import { afterEach, describe, expect, it, vi } from "vitest";
import { routeFor, type ProfileState } from "@/lib/routing";

const out: ProfileState = { signedIn: false };
const noSchool: ProfileState = { signedIn: true, school: null, grade: null, status: "pending" };
const noGrade: ProfileState = { signedIn: true, school: "경성고", grade: null, status: "pending" };
const pending: ProfileState = { signedIn: true, school: "경성고", grade: 2, status: "pending" };
const paused: ProfileState = { signedIn: true, school: "경성고", grade: 2, status: "paused" };
const approved: ProfileState = { signedIn: true, school: "경성고", grade: 2, status: "approved" };

describe("routeFor", () => {
  it.each([
    [out, "/", "/login"],
    [out, "/waiting", "/login"],
    [out, "/login", null],
    [out, "/auth/callback", null],
    [noSchool, "/", "/onboarding/school"],
    [noSchool, "/login", "/onboarding/school"],
    [noSchool, "/onboarding/school", null],
    [noGrade, "/", "/onboarding/school"],
    [pending, "/", "/waiting"],
    [pending, "/anything", "/waiting"],
    [pending, "/onboarding/school", "/waiting"],
    [pending, "/waiting", null],
    [paused, "/", "/waiting"],
    [approved, "/login", "/"],
    [approved, "/onboarding/school", "/"],
    [approved, "/waiting", "/"],
    [approved, "/", null],
    [approved, "/cards", null],
  ] as const)("%o at %s → %s", (state, path, expected) => {
    expect(routeFor(state, path)).toBe(expected);
  });

  it("sends a person whose profile could not be read to /waiting, not onboarding", () => {
    const unknown: ProfileState = { signedIn: true, school: null, grade: null, status: "unknown" };
    expect(routeFor(unknown, "/")).toBe("/waiting");
    expect(routeFor(unknown, "/onboarding/school")).toBe("/waiting");
    expect(routeFor(unknown, "/waiting")).toBeNull();
  });

  it("never blocks the auth callback, whatever the state", () => {
    for (const s of [out, noSchool, pending, approved]) expect(routeFor(s, "/auth/callback")).toBeNull();
  });
});

describe("dev screen gallery", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("is open without login in development", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(routeFor(out, "/dev/screens")).toBeNull();
  });

  it("needs login in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(routeFor(out, "/dev/screens")).toBe("/login");
  });
});
