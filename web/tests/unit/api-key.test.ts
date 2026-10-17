import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const upsertSelect = vi.fn();
const upsert = vi.fn(() => ({ select: upsertSelect }));
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabase: async () => ({
    auth: { getClaims: async () => ({ data: { claims: { sub: "u1" } } }) },
    from: () => ({ upsert }),
  }),
}));
const verifyKey = vi.fn();
vi.mock("@/lib/server/gemini", () => ({ verifyKey: (k: string) => verifyKey(k) }));

import { POST } from "@/app/api/setup/key/route";

const post = (body: unknown) =>
  POST(new Request("https://x/api/setup/key", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } }));

beforeEach(() => {
  vi.stubEnv("AI_KEY_SECRET", randomBytes(32).toString("base64"));
  [upsert, upsertSelect, verifyKey].forEach((f) => f.mockReset());
  upsert.mockImplementation(() => ({ select: upsertSelect }));
  upsertSelect.mockResolvedValue({ data: [{ user_id: "u1" }], error: null });
});
afterEach(() => vi.unstubAllEnvs());

describe("POST /api/setup/key", () => {
  it("trims, verifies and stores an encrypted key", async () => {
    verifyKey.mockResolvedValue("ok");
    const res = await post({ key: "  AIzaSyABCDwxyz \n" });
    expect(await res.json()).toEqual({ ok: true, last4: "wxyz" });
    expect(verifyKey).toHaveBeenCalledWith("AIzaSyABCDwxyz");
    const row = (upsert.mock.calls[0] as unknown[])[0] as Record<string, string>;
    expect(row.user_id).toBe("u1");
    expect(JSON.stringify(row)).not.toContain("AIzaSyABCDwxyz");
  });

  it("rejects an empty key", async () => {
    const res = await post({ key: "   " });
    expect(res.status).toBe(400);
    expect(verifyKey).not.toHaveBeenCalled();
  });

  it("does not store a key Google rejects", async () => {
    verifyKey.mockResolvedValue("invalid");
    const res = await post({ key: "wrong" });
    expect(await res.json()).toEqual({ ok: false, reason: "invalid" });
    expect(upsert).not.toHaveBeenCalled();
  });

  it("fails clearly when the server secret is missing", async () => {
    vi.stubEnv("AI_KEY_SECRET", "");
    verifyKey.mockResolvedValue("ok");
    const res = await post({ key: "AIzaSyABCDwxyz" });
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ ok: false, reason: "config" });
  });

  it("reports failed when the row was not saved (e.g. not approved)", async () => {
    verifyKey.mockResolvedValue("ok");
    upsertSelect.mockResolvedValue({ data: [], error: null });
    expect(await (await post({ key: "AIzaSyABCDwxyz" })).json()).toEqual({ ok: false, reason: "failed" });
  });
});
