import { connection, NextResponse } from "next/server";

/** Which build is live right now (Vercel sets the commit SHA per deployment). */
export async function GET() {
  await connection();
  return NextResponse.json(
    { build: process.env.NEXT_PUBLIC_BUILD_ID ?? "dev" },
    { headers: { "Cache-Control": "no-store" } },
  );
}
