import { beforeEach, describe, expect, it, vi } from "vitest";
import { validateSlots } from "@/lib/schedule";

describe("validateSlots", () => {
  it("keeps good slots, sorted by day then time", () => {
    expect(
      validateSlots([
        { day: "tue", start: "19:00", end: "22:00", kind: "academy", label: "과학학원" },
        { day: "mon", start: "08:00", end: "16:30", kind: "school", label: "학교" },
      ]),
    ).toEqual([
      { day: "mon", start: "08:00", end: "16:30", kind: "school", label: "학교" },
      { day: "tue", start: "19:00", end: "22:00", kind: "academy", label: "과학학원" },
    ]);
  });

  it("drops bad times, reversed ranges and unknown days", () => {
    expect(
      validateSlots([
        { day: "mon", start: "25:00", end: "26:00", kind: "school", label: "x" },
        { day: "mon", start: "8시", end: "16:30", kind: "school", label: "x" },
        { day: "mon", start: "18:00", end: "17:00", kind: "academy", label: "x" },
        { day: "funday", start: "08:00", end: "09:00", kind: "school", label: "x" },
        "garbage",
        null,
      ]),
    ).toEqual([]);
  });

  it("allows sleep to cross midnight", () => {
    expect(validateSlots([{ day: "mon", start: "00:30", end: "07:00", kind: "sleep", label: "취침" }])).toHaveLength(1);
    expect(validateSlots([{ day: "mon", start: "23:30", end: "07:00", kind: "sleep", label: "취침" }])).toHaveLength(1);
  });

  it("turns an unknown kind into other and fills an empty label", () => {
    expect(validateSlots([{ day: "sat", start: "10:00", end: "12:00", kind: "party", label: "  " }])).toEqual([
      { day: "sat", start: "10:00", end: "12:00", kind: "other", label: "일정" },
    ]);
  });

  it("is not an array → nothing", () => {
    expect(validateSlots({ day: "mon" })).toEqual([]);
  });
});

const upsertSelect = vi.fn();
const generateJson = vi.fn();
const loadMyKey = vi.fn();
vi.mock("@/lib/server/session", async (orig) => ({
  ...(await orig<typeof import("@/lib/server/session")>()),
  apiUser: async () => ({ userId: "u1", supabase: { from: () => ({ upsert: () => ({ select: upsertSelect }) }) } }),
}));
vi.mock("@/lib/server/aiKey", () => ({ loadMyKey: () => loadMyKey() }));
vi.mock("@/lib/server/gemini", async (orig) => ({
  ...(await orig<typeof import("@/lib/server/gemini")>()),
  generateJson: (o: unknown) => generateJson(o),
}));

import { POST, PUT } from "@/app/api/setup/schedule/route";

const req = (method: string, body: unknown) =>
  new Request("https://x/api/setup/schedule", { method, body: JSON.stringify(body), headers: { "content-type": "application/json" } });

beforeEach(() => {
  vi.stubEnv("AI_KEY_SECRET", "x");
  [upsertSelect, generateJson, loadMyKey].forEach((f) => f.mockReset());
  loadMyKey.mockResolvedValue("AIzaKey");
});

describe("schedule API", () => {
  it("organizes text with AI and returns only valid slots", async () => {
    generateJson.mockResolvedValue({
      ok: true,
      data: [
        { day: "mon", start: "08:00", end: "16:30", kind: "school", label: "학교" },
        { day: "mon", start: "99:00", end: "16:30", kind: "school", label: "bad" },
      ],
    });
    const body = await (await POST(req("POST", { text: "학교 8시~4시 반" }))).json();
    expect(body).toEqual({ ok: true, slots: [{ day: "mon", start: "08:00", end: "16:30", kind: "school", label: "학교" }] });
  });

  it("asks to rewrite when nothing usable came back", async () => {
    generateJson.mockResolvedValue({ ok: true, data: [] });
    expect(await (await POST(req("POST", { text: "몰라" }))).json()).toEqual({ ok: false, reason: "empty" });
  });

  it("passes AI failures through", async () => {
    generateJson.mockResolvedValue({ ok: false, reason: "quota" });
    expect(await (await POST(req("POST", { text: "학교" }))).json()).toEqual({ ok: false, reason: "quota" });
  });

  it("needs a saved key", async () => {
    loadMyKey.mockResolvedValue(null);
    expect(await (await POST(req("POST", { text: "학교" }))).json()).toEqual({ ok: false, reason: "nokey" });
  });

  it("refuses empty or very long text", async () => {
    expect((await POST(req("POST", { text: "  " }))).status).toBe(400);
    expect((await POST(req("POST", { text: "가".repeat(2001) }))).status).toBe(400);
  });

  it("saves the raw text and re-validated slots", async () => {
    upsertSelect.mockResolvedValue({ data: [{ user_id: "u1" }], error: null });
    const body = await (await PUT(req("PUT", { raw: "학교", slots: [{ day: "mon", start: "08:00", end: "16:30", kind: "school", label: "학교" }, "bad"] }))).json();
    expect(body).toEqual({ ok: true });
  });
});
