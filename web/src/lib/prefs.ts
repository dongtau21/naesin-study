import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_BUDDY, isBuddyId, type BuddyId } from "./buddies";
import { parseNotify, type NotifyPrefs } from "./notify";
import { parsePlan, type PlanPrefs } from "./plan";
import { parseRest, type RestPrefs } from "./rest";
import { parseShop, type ShopPrefs } from "./shop";
import { parseScores, type Scores } from "./admission";

/** Settings that follow the account across devices (profiles.prefs). */
export type Prefs = {
  sound: boolean;
  buddy: BuddyId;
  start: "basics" | "placement" | null;
  placed: boolean;
  /** the school/grade group the person confirmed ("경성고:2"); asked again if the school changes */
  group: string | null;
  /** 범위에서 뺀 공부 팩 (AI 어시스턴트가 "이 단원 범위 아니야"로 숨김) */
  hidden?: string[];
  /** 매일 커리큘럼: 하루 돌 개수·과목 비율 (없으면 아직 안 정함) */
  plan?: PlanPrefs;
  /** 알림 (홈 화면 앱 푸시): 켜기·맛·수업 시간 */
  notify?: NotifyPrefs;
  /** 휴식권: 쓴 날·산 장 */
  rest?: RestPrefs;
  /** 상점: 쓴 보석·가진 것·끼운 것 */
  shop?: ShopPrefs;
  /** 성적·내신 계산기·관심 대학 */
  scores?: Scores;
  /** 앱 둘러보기(사용설명서)를 봤음 */
  tour?: boolean;
};

export const DEFAULT_PREFS: Prefs = { sound: true, buddy: DEFAULT_BUDDY, start: null, placed: false, group: null, hidden: [] };

/** Same rule as the database's school_key: "경성 고등학교" = "경성고등학교" = "경성고". */
export function groupKey(school: string | null | undefined, grade: number | null | undefined): string | null {
  if (!school || !grade) return null;
  return `${school.replace(/s+/g, "").replace(/고등학교$/, "고")}:${grade}`;
}

export function parsePrefs(raw: unknown): Prefs {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    sound: typeof r.sound === "boolean" ? r.sound : DEFAULT_PREFS.sound,
    // keep a known buddy even before its pictures arrive, so a save never drops the choice
    buddy: isBuddyId(r.buddy) ? r.buddy : DEFAULT_PREFS.buddy,
    start: r.start === "basics" || r.start === "placement" ? r.start : null,
    placed: r.placed === true,
    group: typeof r.group === "string" && r.group.length <= 80 ? r.group : null,
    plan: parsePlan(r.plan) ?? undefined,
    notify: r.notify ? parseNotify(r.notify) : undefined,
    rest: parseRest(r.rest),
    shop: parseShop(r.shop),
    scores: parseScores(r.scores),
    tour: r.tour === true ? true : undefined,
    hidden: Array.isArray(r.hidden) ? r.hidden.filter((h): h is string => typeof h === "string").slice(0, 60) : [],
  };
}

type Client = Pick<SupabaseClient, "auth" | "from">;

export async function loadPrefs(supabase: Client): Promise<Prefs> {
  try {
    const { data } = await supabase.auth.getUser();
    if (!data.user) return DEFAULT_PREFS;
    const { data: row, error } = await supabase.from("profiles").select("prefs").eq("id", data.user.id).maybeSingle();
    return error ? DEFAULT_PREFS : parsePrefs(row?.prefs);
  } catch {
    return DEFAULT_PREFS;
  }
}

export async function savePrefs(supabase: Client, prefs: Prefs): Promise<{ ok: boolean }> {
  try {
    const { data } = await supabase.auth.getUser();
    if (!data.user) return { ok: false };
    const { data: rows, error } = await supabase.from("profiles").update({ prefs }).eq("id", data.user.id).select("id");
    return { ok: !error && rows?.length === 1 };
  } catch {
    return { ok: false };
  }
}
