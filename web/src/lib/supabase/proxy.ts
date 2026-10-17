import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { ProfileState } from "@/lib/routing";
import { supabaseEnv } from "./env";

/** Refreshes the session cookies and reads who this request belongs to. */
export async function readSession(request: NextRequest) {
  const { url, key } = supabaseEnv();
  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return { state: { signedIn: false } as ProfileState, response: () => response };

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("school, grade, status")
    .eq("id", userId)
    .maybeSingle();

  const state: ProfileState = {
    signedIn: true,
    school: profile?.school ?? null,
    grade: profile?.grade ?? null,
    status: error ? "unknown" : (profile?.status ?? "pending"),
  };
  return { state, response: () => response };
}

/** A redirect that keeps any refreshed session cookies. */
export function redirectKeepingCookies(request: NextRequest, from: NextResponse, to: string) {
  const redirect = NextResponse.redirect(new URL(to, request.url));
  from.cookies.getAll().forEach((c) => redirect.cookies.set(c));
  from.headers.forEach((v, k) => {
    if (k.toLowerCase() !== "set-cookie" && k.toLowerCase() !== "x-middleware-next") redirect.headers.set(k, v);
  });
  return redirect;
}
