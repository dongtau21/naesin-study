import { describe, expect, it } from "vitest";
import { achievementOf, fitOf, predict, grade9Of, neededFinal, normCdf, normInv, parseScores, rowGrade, scoreReport, to5, to9, topShare } from "@/lib/admission";
import { cancelRest, parseRest, restBlock, spendRest, ticketsLeft } from "@/lib/rest";
import { buy, dealOf, EMPTY_SHOP, parseShop, priceOf, walletOf, wear } from "@/lib/shop";
import { buildDays, dayMark, streakOf } from "@/lib/streak";
import { chooseNotice, DEFAULT_NOTIFY } from "@/lib/notify";
import { parsePrefs } from "@/lib/prefs";

describe("휴식권 (rest.ts)", () => {
  const empty = { days: [], extra: 0 };
  it("한 달 2장 무료, 그다음은 산 장", () => {
    let r = spendRest(empty, "2026-10-03");
    r = spendRest(r, "2026-10-09");
    expect(ticketsLeft(r, "2026-10-20")).toEqual({ free: 0, extra: 0, total: 0 });
    expect(restBlock(r, "2026-10-20", null)).toBe("none");
    const bought = { ...r, extra: 1 };
    const used = spendRest(bought, "2026-10-20");
    expect(used.extra).toBe(0);
    // 다음 달엔 다시 2장
    expect(ticketsLeft(used, "2026-11-01").total).toBe(2);
  });
  it("같은 날 두 번 X, 시험 D-7 안 X", () => {
    const r = spendRest(empty, "2026-12-01");
    expect(restBlock(r, "2026-12-01", null)).toBe("used");
    expect(restBlock(empty, "2026-12-08", "2026-12-14")).toBe("exam");
    expect(restBlock(empty, "2026-12-06", "2026-12-14")).toBeNull();
  });
  it("취소하면 산 장은 돌려받는다", () => {
    let r = { days: ["2026-10-01", "2026-10-02"], extra: 1 };
    r = spendRest(r, "2026-10-05");
    expect(r.extra).toBe(0);
    expect(cancelRest(r, "2026-10-05")).toEqual({ days: ["2026-10-01", "2026-10-02"], extra: 1 });
    expect(cancelRest(spendRest(empty, "2026-10-05"), "2026-10-05")).toEqual(empty);
  });
  it("이상한 값은 버린다", () => {
    expect(parseRest({ days: ["x", "2026-10-01", "2026-10-01"], extra: -3 })).toEqual({ days: ["2026-10-01"], extra: 0 });
    expect(parseRest(null)).toBeUndefined();
  });
  it("쉬는 날은 연속일로 친다", () => {
    const days = buildDays([{ study_date: "2026-10-20", ms: 20 * 60_000 }, { study_date: "2026-10-22", ms: 20 * 60_000 }], [], ["2026-10-21"]);
    expect(dayMark(days.get("2026-10-21"))).toBe("rest");
    expect(streakOf(days, "2026-10-22").count).toBe(3);
  });
  it("쉬는 날엔 알림 X, 밤 알림은 /rest로", () => {
    const base = { prefs: { ...DEFAULT_NOTIFY, on: true }, studiedToday: false, studiedYesterday: true, sentKinds: [], lastSentAt: null, rival: null };
    const night = new Date("2026-10-21T13:35:00Z"); // 22:35 KST
    expect(chooseNotice({ ...base, now: night, state: { day: "2026-10-21", done: 0, total: 6, behind: false, exam: null, rest: true } })).toBeNull();
    expect(chooseNotice({ ...base, now: night, state: { day: "2026-10-21", done: 0, total: 6, behind: false, exam: null } })?.url).toBe("/rest");
  });
});

describe("상점 (shop.ts)", () => {
  it("보석 = 돌 5 · 공부한 날 10 · 7일 연속 50 · 부스터 날 돌 2배 − 쓴 것", () => {
    const w = walletOf({ stonesByDay: { "2026-10-20": 4, "2026-10-21": 2 }, keptDays: 3, best: 8 }, { ...EMPTY_SHOP, boost: ["2026-10-21"], spent: 20 });
    expect(w.parts).toEqual({ stones: 30, days: 30, streak: 50, boost: 10 });
    expect(w.gems).toBe(100);
  });
  it("사기: 모자라면 X, 꾸미기는 한 번만 + 바로 장착, 휴식권은 가방으로", () => {
    expect(buy(EMPTY_SHOP, "t-sprout", 10, "2026-10-24", 0)).toEqual({ ok: false, error: "poor" });
    const r = buy(EMPTY_SHOP, "f-blue", 1000, "2026-10-24", 0);
    expect(r.ok && r.shop.wear.flame).toBe("f-blue");
    expect(r.ok && buy(r.shop, "f-blue", 1000, "2026-10-24", 0)).toEqual({ ok: false, error: "owned" });
    const t = buy(EMPTY_SHOP, "rest", 1000, "2026-10-24", 0);
    expect(t.ok && t.restExtra).toBe(1);
    const b = buy(EMPTY_SHOP, "boost", 1000, "2026-10-24", 0);
    expect(b.ok && buy(b.shop, "boost", 1000, "2026-10-24", 0)).toEqual({ ok: false, error: "boosted" });
  });
  it("오늘의 특가는 30% (꾸미기만, 날마다 같음)", () => {
    const d = dealOf("2026-10-24");
    expect(dealOf("2026-10-24")).toEqual(d);
    expect(priceOf(d.id, "2026-10-24")).toBe(d.price);
    expect(d.id).not.toBe("rest");
  });
  it("가진 것만 장착, 이상한 기록은 정리", () => {
    expect(wear(EMPTY_SHOP, "title", "t-top")).toEqual(EMPTY_SHOP);
    expect(parseShop({ owned: ["f-blue", "nope", "rest"], wear: { flame: "f-blue", title: "t-top" }, spent: -5 })).toEqual({ spent: 0, owned: ["f-blue"], wear: { flame: "f-blue" }, boost: [] });
  });
  it("설정 저장이 휴식권·상점·성적을 안 지운다", () => {
    const p = parsePrefs({ rest: { days: ["2026-10-01"], extra: 2 }, shop: { spent: 50, owned: ["f-blue"], wear: {}, boost: [] }, scores: { target: 2 }, tour: true });
    expect(p.rest?.extra).toBe(2);
    expect(p.shop?.owned).toEqual(["f-blue"]);
    expect(p.scores?.target).toBe(2);
    expect(p.tour).toBe(true);
  });
});

describe("입시 계산 (admission.ts)", () => {
  it("정규분포", () => {
    expect(normCdf(0)).toBeCloseTo(0.5, 6);
    expect(normCdf(1.2816)).toBeCloseTo(0.9, 3);
    expect(normInv(0.9)).toBeCloseTo(1.2816, 3);
  });
  it("점수 → 위에서 % · 9등급 · 성취도", () => {
    expect(topShare(80, 65, 15)!).toBeCloseTo(0.1587, 3);
    expect(grade9Of(0.03)).toBe(1);
    expect(grade9Of(0.1587)).toBe(3);
    expect(achievementOf(90)).toBe("A");
    expect(achievementOf(79.9)).toBe("C");
  });
  it("5등급 ↔ 9등급 대략 환산 (등급 칸 가운데끼리)", () => {
    expect(to9(1)).toBe(1.55);
    expect(to9(3)).toBe(5);
    expect(to5(to9(2))).toBeCloseTo(2, 1);
  });
  it("기말 필요 점수: 성취도 A 기준 / 등급 기준", () => {
    const a = neededFinal({ mid: 88, target: 1 });
    expect(a.basis).toBe("achievement");
    expect(a.score).toBe(94); // (90 − 88×0.35 − 88×0.3) / 0.35 = 93.7
    const g = neededFinal({ mid: 70, mean: 60, sd: 15, target: 1 });
    expect(g.basis).toBe("grade");
    expect(g.goal).toBeCloseTo(60 + 1.2816 * 15, 0);
    expect(g.now.grade5).toBe(2); // Z 0.67 → 위에서 25%
    expect(neededFinal({ mid: 20, target: 1 }).possible).toBe(false);
  });
  it("안정·적정·소신·도전·위험", () => {
    expect(fitOf(2.0, 2.5).fit).toBe("안정");
    expect(fitOf(2.4, 2.45).fit).toBe("적정");
    expect(fitOf(2.6, 2.5).fit).toBe("소신");
    expect(fitOf(2.8, 2.5).fit).toBe("도전");
    expect(fitOf(3.5, 2.5).fit).toBe("위험");
    expect(fitOf(2.0, 2.5).chance).toBeGreaterThan(fitOf(3.5, 2.5).chance);
  });
  it("학기 성적표: 등급 · 석차 · 점수로, 단위 가중 평균 + 교과 묶음", () => {
    expect(rowGrade({ subject: "영어", units: 4, rank: 8, students: 120 })).toBe(1);
    expect(rowGrade({ subject: "수학", units: 4, score: 80, mean: 65, sd: 15 })).toBe(2);
    const r = scoreReport([{ id: "1-1", name: "1학년 1학기", rows: [{ subject: "공통영어1", units: 4, grade: 1 }, { subject: "한국사1", units: 3, grade: 3 }, { subject: "체육", units: 2, grade: 2 }] }]);
    expect(r.all).toBe(1.89);
    expect(r.byGroup.find((g) => g.name === "국영수사과")?.avg).toBe(1.86);
  });
  it("저장된 성적 정리", () => {
    const s = parseScores({ terms: [{ id: "a", name: "x", rows: [{ subject: "영어", units: 99, grade: 2 }] }], target: 9, likes: [{ univ: "부산대", dept: "수학교육과", type: "학생부교과", cut70: 2.28 }, { univ: "" }] })!;
    expect(s.terms[0].rows[0].units).toBe(0);
    expect(s.target).toBe(1);
    expect(s.likes).toHaveLength(1);
  });
});

describe("합격 예측 (3개년 + 추세)", () => {
  it("예상 컷 = 0.5·0.3·0.2 가중 + 추세×0.3, 컷과 같으면 약 60%", () => {
    const rows = [
      { year: "2025", cut50: 2.0, cut70: 2.2 },
      { year: "2024", cut50: 2.1, cut70: 2.3 },
      { year: "2023", cut50: 2.2, cut70: 2.4 },
    ];
    const p = predict(rows, 2.0)!;
    // (2.2×.5 + 2.3×.3 + 2.4×.2) = 2.27, 추세 −0.1 → −0.03
    expect(p.est).toBe(2.24);
    expect(p.trend).toBe(-0.1);
    expect(p.sd).toBeCloseTo(0.2 / 0.52, 2);
    expect(predict([{ year: "2025", cut50: null, cut70: 2.5 }], 2.5)!.chance).toBe(60);
    expect(predict(rows, 1.5)!.fit).toBe("안정");
    expect(predict(rows, 2.6)!.fit).toBe("도전");
    expect(predict(rows, 3.2)!.fit).toBe("위험");
    expect(predict([{ year: "2025", cut50: null, cut70: null }], 2)).toBeNull();
  });
});
