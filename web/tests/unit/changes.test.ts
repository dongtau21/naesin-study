import { describe, expect, it, vi } from "vitest";
import { applyUndo, listChanges, recordChange } from "@/lib/server/changes";

/** A tiny supabase stand-in: every query on a table resolves to that table's next result; calls are recorded. */
function fake(results: Record<string, { data?: unknown; error?: unknown }[]>) {
  const calls: { table: string; op: string; args: unknown[] }[] = [];
  const from = (table: string) => {
    const q: Record<string, unknown> = {};
    const settle = () => Promise.resolve(results[table]?.shift() ?? { data: null, error: null });
    for (const op of ["select", "insert", "update", "upsert", "delete", "eq", "in", "order", "limit"])
      q[op] = (...args: unknown[]) => {
        calls.push({ table, op, args });
        return q;
      };
    q.single = settle;
    q.maybeSingle = settle;
    q.then = (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) => settle().then(ok, bad);
    return q;
  };
  return { me: { supabase: { from: vi.fn(from) } as never, userId: "u1" }, calls };
}
const missing = { data: null, error: { code: "42P01" } };

describe("assistant changes", () => {
  it("before SQL 0025 there is nothing to record or list, and nothing breaks", async () => {
    const f = fake({ assistant_changes: [missing, missing] });
    expect(await recordChange(f.me, { kind: "add", label: "x" })).toBeNull();
    expect(await listChanges(f.me, "2026-10-21")).toBeNull();
  });

  it("records and gives back the id", async () => {
    const f = fake({ assistant_changes: [{ data: { id: 7 } }] });
    expect(await recordChange(f.me, { kind: "add", label: "x", undo: { type: "deleteProject", id: "p-1" } })).toBe(7);
  });

  it("undoing a new 돌다리 deletes it and marks the change undone", async () => {
    const f = fake({ assistant_changes: [{ data: { undo: { type: "deleteProject", id: "p-11111111-1111-1111-1111-111111111111" }, undone: false } }, { error: null }], projects: [{ error: null }] });
    expect(await applyUndo(f.me, 3)).toBe("ok");
    expect(f.calls.some((c) => c.table === "projects" && c.op === "delete")).toBe(true);
    expect(f.calls.some((c) => c.table === "assistant_changes" && c.op === "update" && (c.args[0] as { undone: boolean }).undone)).toBe(true);
  });

  it("undoing a stone mark puts the old progress back", async () => {
    const before = { stages: ["a"], max: 3 };
    const f = fake({ assistant_changes: [{ data: { undo: { type: "progress", packId: "korean_history-2-4", data: before }, undone: false } }, { error: null }], pack_progress: [{ error: null }] });
    expect(await applyUndo(f.me, 4)).toBe("ok");
    const up = f.calls.find((c) => c.table === "pack_progress" && c.op === "upsert");
    expect((up?.args[0] as { data: unknown }).data).toEqual(before);
  });

  it("says gone when it was already undone", async () => {
    const f = fake({ assistant_changes: [{ data: { undo: { type: "hidden", hidden: [] }, undone: true } }] });
    expect(await applyUndo(f.me, 5)).toBe("gone");
  });
});
