import { describe, expect, it, vi } from "vitest";
import { fetchStatus, saveSchool } from "@/lib/profile";

function fakeClient(opts: { updateError?: unknown; status?: string | null; updatedRows?: number } = {}) {
  const rows = Array.from({ length: opts.updatedRows ?? 1 }, () => ({ id: "u1" }));
  const selectAfterUpdate = vi.fn().mockResolvedValue({ data: opts.updateError ? null : rows, error: opts.updateError ?? null });
  const eq = vi.fn(() => ({ select: selectAfterUpdate }));
  const update = vi.fn(() => ({ eq }));
  const maybeSingle = vi.fn().mockResolvedValue({ data: opts.status === null ? null : { status: opts.status ?? "pending" }, error: null });
  const select = vi.fn(() => ({ eq: () => ({ maybeSingle }) }));
  return {
    client: {
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: "u1" } } }) },
      from: vi.fn(() => ({ update, select })),
    },
    update,
    eq,
  };
}

describe("saveSchool", () => {
  it("trims the school name and saves school and grade for the current user", async () => {
    const f = fakeClient();
    expect(await saveSchool(f.client as never, { school: "  경성고 ", grade: 2 })).toEqual({ ok: true });
    expect(f.update).toHaveBeenCalledWith({ school: "경성고", grade: 2 });
    expect(f.eq).toHaveBeenCalledWith("id", "u1");
  });

  it("refuses an empty school name without calling the database", async () => {
    const f = fakeClient();
    expect(await saveSchool(f.client as never, { school: "   ", grade: 1 })).toEqual({ ok: false });
    expect(f.update).not.toHaveBeenCalled();
  });

  it("refuses a school name longer than 40 characters", async () => {
    const f = fakeClient();
    expect(await saveSchool(f.client as never, { school: "가".repeat(41), grade: 1 })).toEqual({ ok: false });
    expect(f.update).not.toHaveBeenCalled();
  });

  it("reports failure when no profile row was updated", async () => {
    const f = fakeClient({ updatedRows: 0 });
    expect(await saveSchool(f.client as never, { school: "경성고", grade: 2 })).toEqual({ ok: false });
  });

  it("reports failure when the update fails", async () => {
    const f = fakeClient({ updateError: { message: "denied" } });
    expect(await saveSchool(f.client as never, { school: "경성고", grade: 3 })).toEqual({ ok: false });
  });
});

describe("fetchStatus", () => {
  it("returns the current user's status", async () => {
    expect(await fetchStatus(fakeClient({ status: "approved" }).client as never)).toBe("approved");
  });

  it("returns null when there is no profile", async () => {
    expect(await fetchStatus(fakeClient({ status: null }).client as never)).toBeNull();
  });
});
