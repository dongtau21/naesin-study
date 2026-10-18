import { beforeEach, describe, expect, it, vi } from "vitest";

const insertSingle = vi.fn();
const insert = vi.fn(() => ({ select: () => ({ single: insertSingle }) }));
const rpc = vi.fn();
vi.mock("@/lib/server/session", async (orig) => ({
  ...(await orig<typeof import("@/lib/server/session")>()),
  apiUser: async () => ({ userId: "u1", supabase: { rpc, from: () => ({ insert }) } }),
}));

import { POST } from "@/app/api/materials/route";

const post = (body: unknown) =>
  POST(new Request("https://x/api/materials", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } }));

beforeEach(() => {
  [insert, insertSingle, rpc].forEach((f) => f.mockReset());
  insert.mockImplementation(() => ({ select: () => ({ single: insertSingle }) }));
  insertSingle.mockResolvedValue({ data: { id: "m1" }, error: null });
  rpc.mockResolvedValue({ data: "g1", error: null });
});

const textbook = { kind: "textbook", subject: "english", title: "영어 교과서", mime: "application/pdf", fileCount: 1, bytes: 1000, rangeFrom: 80, rangeTo: 132 };
const notes = { kind: "notes", subject: "science", title: "오늘 필기", mime: "image/jpeg", fileCount: 3, bytes: 900 };

describe("POST /api/materials", () => {
  it("puts shared kinds in my group and counts the exam-range pages", async () => {
    expect(await (await post(textbook)).json()).toEqual({ ok: true, id: "m1", ownerId: "u1" });
    expect(rpc).toHaveBeenCalledWith("ensure_my_group");
    const row = (insert.mock.calls[0] as unknown[])[0] as Record<string, unknown>;
    expect(row).toMatchObject({ group_id: "g1", total: 53, range_from: 80, range_to: 132, owner_id: "u1" });
  });

  it("keeps notes private and counts photos", async () => {
    await post(notes);
    expect(rpc).not.toHaveBeenCalled();
    expect((insert.mock.calls[0] as unknown[])[0]).toMatchObject({ group_id: null, total: 3 });
  });

  it.each([
    ["unknown kind", { ...notes, kind: "diary" }],
    ["missing subject", { ...notes, subject: undefined }],
    ["photos for a textbook", { ...textbook, mime: "image/jpeg" }],
    ["pdf for notes", { ...notes, mime: "application/pdf", fileCount: 1 }],
    ["too many photos", { ...notes, fileCount: 21 }],
    ["pdf parts without a range", { ...textbook, fileCount: 2, rangeFrom: null, rangeTo: null }],
    ["more parts than allowed", { ...textbook, fileCount: 21 }],
    ["huge file", { ...textbook, bytes: 60_000_000 }],
    ["backwards range", { ...textbook, rangeFrom: 132, rangeTo: 80 }],
    ["empty title", { ...notes, title: "  " }],
  ])("rejects %s", async (_l, body) => {
    expect((await post(body)).status).toBe(400);
    expect(insert).not.toHaveBeenCalled();
  });

  it("explains when the group can't be found (e.g. not approved)", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    expect(await (await post(textbook)).json()).toEqual({ ok: false, reason: "group" });
  });
});
