import { NextResponse, type NextRequest } from "next/server";
import { routeFor } from "@/lib/routing";
import { readSession, redirectKeepingCookies } from "@/lib/supabase/proxy";

/** The old address forwards to the real one, so everyone signs in on one site (logins don't cross addresses). */
const OLD_HOST = "naesin-study.vercel.app";
const HOME = "https://www.naesinstudy.cloud";

export async function proxy(request: NextRequest) {
  if (request.headers.get("host") === OLD_HOST) {
    return NextResponse.redirect(new URL(request.nextUrl.pathname + request.nextUrl.search, HOME), 308);
  }
  const { state, response } = await readSession(request);
  const target = routeFor(state, request.nextUrl.pathname);
  return target ? redirectKeepingCookies(request, response(), target) : response();
}

export const config = {
  matcher: ["/((?!_next/|icons/|manifest\\.webmanifest$|sw\\.js$|favicon\\.ico$|.*\\.(?:png|jpg|jpeg|svg|webp|ico|txt|woff2?)$).*)"],
};
