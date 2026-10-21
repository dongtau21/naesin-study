import { describe, expect, it, vi } from "vitest";
import { DEFAULT_PREFS, loadPrefs, parsePrefs, savePrefs } from "@/lib/prefs";

function client(opts: { rows?: number; error?: unknown; prefs?: unknown; readError?: unknown } = {}) {
  const selectAfter = vi.fn().mockResolvedValue({
    data: opts.error ? null : Array.from({ length: opts.rows ?? 1 }, () => ({ id: "u1" })),
    error: opts.error ?? null,
  });
  const eqUpdate = vi.fn(() => ({ select: selectAfter }));
  const update = vi.fn(() => ({ eq: eqUpdate }));
  const maybeSingle = vi.fn().mockResolvedValue({ data: opts.readError ? null : { prefs: opts.prefs ?? {} }, error: opts.readError ?? null });
  const select = vi.fn(() => ({ eq: () => ({ maybeSingle }) }));
  return {
    c: { auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: "u1" } } }) }, from: vi.fn(() => ({ update, select })) },
    update,
  };
}

describe("prefs", () => {
  it("defaults sound to on", () => {
    expect(DEFAULT_PREFS).toEqual({ sound: true, buddy: "hachiware", start: null, placed: false, group: null, hidden: [] });
    expect(parsePrefs({})).toEqual({ sound: true, buddy: "hachiware", start: null, placed: false, group: null, hidden: [] });
    expect(parsePrefs({ sound: false, buddy: "hachiware", start: null, placed: false, group: null, hidden: [] })).toEqual({ sound: false, buddy: "hachiware", start: null, placed: false, group: null, hidden: [] });
    expect(parsePrefs({ sound: "nope" })).toEqual({ sound: true, buddy: "hachiware", start: null, placed: false, group: null, hidden: [] });
  });

  it("loads saved prefs, falling back to defaults on error", async () => {
    expect(await loadPrefs(client({ prefs: { sound: false, buddy: "hachiware", start: null, placed: false, group: null } }).c as never)).toEqual({ sound: false, buddy: "hachiware", start: null, placed: false, group: null, hidden: [] });
    expect(await loadPrefs(client({ readError: { message: "x" } }).c as never)).toEqual({ sound: true, buddy: "hachiware", start: null, placed: false, group: null, hidden: [] });
  });

  it("saves and confirms exactly one row changed", async () => {
    const f = client();
    expect(await savePrefs(f.c as never, { sound: false, buddy: "hachiware", start: null, placed: false, group: null, hidden: [] })).toEqual({ ok: true });
    expect(f.update).toHaveBeenCalledWith({ prefs: { sound: false, buddy: "hachiware", start: null, placed: false, group: null, hidden: [] } });
    expect(await savePrefs(client({ rows: 0 }).c as never, { sound: false, buddy: "hachiware", start: null, placed: false, group: null, hidden: [] })).toEqual({ ok: false });
    expect(await savePrefs(client({ error: { message: "x" } }).c as never, { sound: false, buddy: "hachiware", start: null, placed: false, group: null, hidden: [] })).toEqual({ ok: false });
  });
});
