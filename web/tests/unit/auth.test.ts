import { describe, expect, it, vi } from "vitest";
import { startGoogleLogin } from "@/lib/auth";

function fakeClient(result: { error: unknown }) {
  return { auth: { signInWithOAuth: vi.fn().mockResolvedValue({ data: {}, ...result }) } };
}

describe("startGoogleLogin", () => {
  it("asks Google to return to this origin's callback", async () => {
    const client = fakeClient({ error: null });
    const result = await startGoogleLogin(client as never, "https://test.vercel.app");
    expect(client.auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: { redirectTo: "https://test.vercel.app/auth/callback" },
    });
    expect(result).toEqual({ ok: true });
  });

  it("reports failure when Supabase returns an error", async () => {
    const client = fakeClient({ error: { message: "nope" } });
    expect(await startGoogleLogin(client as never, "http://localhost:3000")).toEqual({ ok: false });
  });

  it("reports failure when the call throws", async () => {
    const client = { auth: { signInWithOAuth: vi.fn().mockRejectedValue(new Error("offline")) } };
    expect(await startGoogleLogin(client as never, "http://localhost:3000")).toEqual({ ok: false });
  });
});
