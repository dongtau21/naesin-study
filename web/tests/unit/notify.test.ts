import { describe, expect, it } from "vitest";
import { chooseNotice, DEFAULT_NOTIFY, MAX_PER_DAY, parseNotify, pokeNotice, quietNow, testNotice, type NotifyInput } from "@/lib/notify";

// 한국 시각으로 시간 만들기 (2026-10-22는 목요일)
const kst = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00+09:00`);
const base = (over: Partial<NotifyInput> = {}): NotifyInput => ({
  now: kst("2026-10-22", "17:10"),
  prefs: { ...DEFAULT_NOTIFY, on: true },
  state: { day: "2026-10-22", done: 0, total: 6, behind: false, exam: "2026-12-14" },
  studiedToday: false,
  studiedYesterday: true,
  sentKinds: [],
  lastSentAt: null,
  rival: null,
  ...over,
});

describe("notify", () => {
  it("parses prefs with safe defaults", () => {
    expect(parseNotify(null)).toEqual(DEFAULT_NOTIFY);
    expect(parseNotify({ on: true, level: "wild", classFrom: "09:00", classTo: "25:00" })).toEqual({ ...DEFAULT_NOTIFY, on: true, level: "wild", classFrom: "09:00" });
  });

  it("stays quiet at night and during weekday classes, not on weekends", () => {
    expect(quietNow(kst("2026-10-22", "23:30"), DEFAULT_NOTIFY)).toBe(true);
    expect(quietNow(kst("2026-10-22", "06:59"), DEFAULT_NOTIFY)).toBe(true);
    expect(quietNow(kst("2026-10-22", "10:00"), DEFAULT_NOTIFY)).toBe(true);
    expect(quietNow(kst("2026-10-24", "10:00"), DEFAULT_NOTIFY)).toBe(false);
    expect(quietNow(kst("2026-10-22", "17:00"), DEFAULT_NOTIFY)).toBe(false);
  });

  it("sends the after-class nudge with how many stones are left", () => {
    const n = chooseNotice(base());
    expect(n?.kind).toBe("start");
    expect(n?.body).toMatch(/6/);
  });

  it("is off when off, nothing before class ends, nothing once studying started", () => {
    expect(chooseNotice(base({ prefs: DEFAULT_NOTIFY }))).toBeNull();
    expect(chooseNotice(base({ now: kst("2026-10-22", "16:40") }))).toBeNull();
    expect(chooseNotice(base({ studiedToday: true }))).toBeNull();
    expect(chooseNotice(base({ state: { day: "2026-10-22", done: 6, total: 6, behind: false, exam: null } }))).toBeNull();
  });

  it("never more than 8 a day, and at least an hour apart", () => {
    expect(chooseNotice(base({ sentKinds: Array(MAX_PER_DAY).fill("x") }))).toBeNull();
    expect(chooseNotice(base({ lastSentAt: kst("2026-10-22", "16:40") }))).toBeNull();
  });

  it("sends each kind once, and skips missed slots instead of flooding", () => {
    const late = base({ now: kst("2026-10-22", "22:40"), state: { day: "2026-10-22", done: 0, total: 6, behind: false, exam: "2026-11-10" } });
    expect(chooseNotice(late)?.kind).toBe("last");
    expect(chooseNotice({ ...late, sentKinds: ["last"] })?.kind).toBe("dday");
  });

  it("names the rival who is ahead", () => {
    const n = chooseNotice(base({ now: kst("2026-10-22", "19:05"), sentKinds: ["start"], rival: { name: "민수", gap: 12 } }));
    expect(n?.body).toContain("민수");
    expect(n?.body).toContain("12");
  });

  it("morning line only after a zero day", () => {
    const m = base({ now: kst("2026-10-22", "07:40"), studiedYesterday: false });
    expect(chooseNotice(m)?.kind).toBe("morning");
    expect(chooseNotice({ ...m, studiedYesterday: true })).toBeNull();
  });

  it("test notice per level", () => {
    expect(testNotice("mild").kind).toBe("test");
  });
});

describe("pokeNotice", () => {
  it("names the friend in the receiver's spice level and opens the friends screen", () => {
    const n = pokeNotice("wild", "민준");
    expect(n.kind).toBe("poke");
    expect(n.body).toContain("민준");
    expect(n.url).toBe("/friends");
    expect(pokeNotice("mild", "   ").body).toContain("친구");
    expect(pokeNotice("spicy", "가".repeat(80)).body.length).toBeLessThan(80);
  });
});
