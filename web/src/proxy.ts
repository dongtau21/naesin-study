import { NextResponse, type NextRequest } from "next/server";
import { routeFor } from "@/lib/routing";
import { readSession, redirectKeepingCookies } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  const { state, response } = await readSession(request);
  const target = routeFor(state, request.nextUrl.pathname);
  return target ? redirectKeepingCookies(request, response(), target) : response();
}

export const config = {
  matcher: ["/((?!_next/|icons/|manifest\\.webmanifest$|favicon\\.ico$|.*\\.(?:png|jpg|jpeg|svg|webp|ico|txt|woff2?)$).*)"],
};
