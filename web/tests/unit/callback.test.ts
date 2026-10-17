import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const exchangeCodeForSession = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabase: async () => ({ auth: { exchangeCodeForSession } }),
}));

import { GET } from "@/app/auth/callback/route";

const call = (query: string) => GET(new NextRequest(`https://app.vercel.app/auth/callback${query}`));

beforeEach(() => exchangeCodeForSession.mockReset());

describe("auth callback", () => {
  it("goes home after a successful code exchange", async () => {
    exchangeCodeForSession.mockResolvedValue({ error: null });
    const res = await call("?code=abc");
    expect(res.headers.get("location")).toBe("https://app.vercel.app/");
  });

  it("returns to login with an error when Google sent an error", async () => {
    const res = await call("?error=access_denied");
    expect(res.headers.get("location")).toBe("https://app.vercel.app/login?error=1");
    expect(exchangeCodeForSession).not.toHaveBeenCalled();
  });

  it("returns to login with an error when the exchange fails", async () => {
    exchangeCodeForSession.mockResolvedValue({ error: { message: "bad code" } });
    const res = await call("?code=abc");
    expect(res.headers.get("location")).toBe("https://app.vercel.app/login?error=1");
  });
});
