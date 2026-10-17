export const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type Day = (typeof DAYS)[number];
export const DAY_NAMES: Record<Day, string> = { mon: "월", tue: "화", wed: "수", thu: "목", fri: "금", sat: "토", sun: "일" };

export const KINDS = ["school", "academy", "self", "sleep", "other"] as const;
export type Kind = (typeof KINDS)[number];
export const KIND_NAMES: Record<Kind, string> = { school: "학교", academy: "학원", self: "자습", sleep: "취침", other: "일정" };

export type Slot = { day: Day; start: string; end: string; kind: Kind; label: string };

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const MAX_SLOTS = 100;

/** Keep only well-formed slots from AI output (or a client), sorted by day then start time. */
export function validateSlots(raw: unknown): Slot[] {
  if (!Array.isArray(raw)) return [];
  const out: Slot[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    if (!DAYS.includes(r.day as Day)) continue;
    if (typeof r.start !== "string" || typeof r.end !== "string" || !TIME.test(r.start) || !TIME.test(r.end)) continue;
    const kind: Kind = KINDS.includes(r.kind as Kind) ? (r.kind as Kind) : "other";
    // Sleep can run past midnight; everything else must end after it starts.
    if (kind !== "sleep" && r.end <= r.start) continue;
    const label = typeof r.label === "string" && r.label.trim() ? r.label.trim().slice(0, 30) : KIND_NAMES[kind];
    out.push({ day: r.day as Day, start: r.start, end: r.end, kind, label });
    if (out.length >= MAX_SLOTS) break;
  }
  return out.sort((a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || a.start.localeCompare(b.start));
}

/** Gemini responseSchema for Slot[]. */
export const SLOTS_SCHEMA = {
  type: "ARRAY",
  items: {
    type: "OBJECT",
    properties: {
      day: { type: "STRING", enum: [...DAYS] },
      start: { type: "STRING", description: "24시간 HH:MM" },
      end: { type: "STRING", description: "24시간 HH:MM" },
      kind: { type: "STRING", enum: [...KINDS] },
      label: { type: "STRING" },
    },
    required: ["day", "start", "end", "kind", "label"],
  },
} as const;
