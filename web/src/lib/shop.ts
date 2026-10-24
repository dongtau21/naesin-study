// 상점 (시안 10-24 상점, 사용자: "다양하고 다채롭게"): 공부해서 모은 💎로 휴식권·부스터·칭호·불꽃 색·완주 축하·소리·카드 배경.
// 보석은 서버가 기록에서 계산한다(돌·연속일·최고 연속) − 쓴 만큼. 돈 주고 사는 건 없음.

export type ShopCategory = "item" | "title" | "flame" | "party" | "sound" | "card";
/** wear = 칭호·불꽃·축하·소리·카드처럼 하나만 고르는 꾸미기 */
export type WearSlot = Exclude<ShopCategory, "item">;

export type ShopItem = {
  id: string;
  cat: ShopCategory;
  name: string;
  /** 한 줄 설명 */
  what: string;
  price: number;
  /** 그림: 이모지 하나 */
  icon: string;
  /** 카드 색 (배경 그라데이션 두 색) */
  tone: [string, string];
  /** 소모품(휴식권·부스터): 여러 번 산다 */
  consumable?: boolean;
};

export const SHOP_CATS: { id: ShopCategory; name: string; icon: string }[] = [
  { id: "item", name: "아이템", icon: "🎒" },
  { id: "title", name: "칭호", icon: "🏷️" },
  { id: "flame", name: "불꽃", icon: "🔥" },
  { id: "party", name: "완주 축하", icon: "🎉" },
  { id: "sound", name: "소리", icon: "🔔" },
  { id: "card", name: "카드 배경", icon: "🖼️" },
];

export const SHOP_ITEMS: ShopItem[] = [
  // 아이템
  { id: "rest", cat: "item", name: "휴식권 1장", what: "아픈 날·행사 날, 🔥 연속일을 지켜 줘요 (한 달 2장 무료 + 더)", price: 200, icon: "🎫", tone: ["#e3f6ff", "#c8ecff"], consumable: true },
  { id: "boost", cat: "item", name: "보석 2배 부스터", what: "오늘 끝내는 돌 보석이 2배 (오늘 하루)", price: 120, icon: "⚡", tone: ["#fff6d6", "#ffe89a"], consumable: true },
  // 칭호 (기록 탭 불꽃 카드 위에 붙어요)
  { id: "t-sprout", cat: "title", name: "새싹 공부러", what: "모든 시작은 새싹부터", price: 50, icon: "🌱", tone: ["#eaffdb", "#d2f7b6"] },
  { id: "t-hunter", cat: "title", name: "오답 사냥꾼", what: "틀린 건 끝까지 쫓아가서 잡는다", price: 150, icon: "🏹", tone: ["#ffe9e9", "#ffd0d0"] },
  { id: "t-dawn", cat: "title", name: "새벽형 인간", what: "남들 잘 때 한 돌 더", price: 150, icon: "🌅", tone: ["#fff0e0", "#ffd9b0"] },
  { id: "t-round", cat: "title", name: "회독 장인", what: "1·2·3회독은 기본", price: 200, icon: "🔁", tone: ["#efe6ff", "#dccbff"] },
  { id: "t-warrior", cat: "title", name: "D-day 전사", what: "시험이 다가올수록 강해진다", price: 250, icon: "⚔️", tone: ["#e7f0ff", "#cddcff"] },
  { id: "t-top", cat: "title", name: "경성 수석 후보", what: "목표는 높게", price: 400, icon: "👑", tone: ["#fff7cc", "#ffe777"] },
  { id: "t-master", cat: "title", name: "내신 정복자", what: "전 과목 1등급의 기운", price: 600, icon: "🏆", tone: ["#ffeedd", "#ffcf99"] },
  // 불꽃 색 (위 연속일 불꽃)
  { id: "f-blue", cat: "flame", name: "파란 불꽃", what: "제일 뜨거운 불은 파랗다", price: 300, icon: "💙", tone: ["#e3f6ff", "#bfe9ff"] },
  { id: "f-purple", cat: "flame", name: "보라 불꽃", what: "신비로운 집중력", price: 300, icon: "💜", tone: ["#f3e8ff", "#e2c9ff"] },
  { id: "f-green", cat: "flame", name: "초록 불꽃", what: "꺼지지 않는 새싹 불", price: 300, icon: "💚", tone: ["#eaffdb", "#c9f3a8"] },
  { id: "f-rainbow", cat: "flame", name: "무지개 불꽃", what: "전설의 불꽃 · 30일 연속급", price: 800, icon: "🌈", tone: ["#ffe9f3", "#e2f2ff"] },
  // 완주 축하 (오늘 할당량 100%일 때)
  { id: "p-confetti", cat: "party", name: "꽃가루", what: "할당량 100%에 색종이 팡!", price: 200, icon: "🎊", tone: ["#fff0f6", "#ffd6e7"] },
  { id: "p-stars", cat: "party", name: "별빛", what: "반짝반짝 별이 쏟아져요", price: 250, icon: "⭐", tone: ["#fffbe0", "#fff0a3"] },
  { id: "p-hearts", cat: "party", name: "하트", what: "수고한 나에게 하트 뿅뿅", price: 250, icon: "💖", tone: ["#ffe9f0", "#ffc9da"] },
  { id: "p-sakura", cat: "party", name: "벚꽃", what: "벚꽃잎이 흩날려요", price: 350, icon: "🌸", tone: ["#fff0f5", "#ffd9e8"] },
  { id: "p-fireworks", cat: "party", name: "불꽃놀이", what: "오늘 완주는 축제다", price: 500, icon: "🎆", tone: ["#e9e6ff", "#cfc8ff"] },
  // 소리 (맞혔을 때)
  { id: "s-xylo", cat: "sound", name: "실로폰", what: "통통 튀는 맑은 소리", price: 200, icon: "🎵", tone: ["#e8fbff", "#c4f1fb"] },
  { id: "s-8bit", cat: "sound", name: "8비트 게임", what: "레벨 업! 띠로링", price: 300, icon: "👾", tone: ["#efe8ff", "#d9c8ff"] },
  { id: "s-music", cat: "sound", name: "오르골", what: "잔잔한 오르골 한 소절", price: 300, icon: "🎶", tone: ["#fff3e3", "#ffe0b8"] },
  // 카드 배경 (기록 탭 불꽃 카드)
  { id: "c-sunset", cat: "card", name: "노을", what: "주황빛 하루 마무리", price: 250, icon: "🌇", tone: ["#ffe2c4", "#ffc0d0"] },
  { id: "c-ocean", cat: "card", name: "바다", what: "시원한 파도", price: 250, icon: "🌊", tone: ["#cdf0ff", "#a8e0ff"] },
  { id: "c-night", cat: "card", name: "밤하늘", what: "별이 빛나는 밤", price: 400, icon: "🌌", tone: ["#2e2a5a", "#4b3f8f"] },
  { id: "c-sakura", cat: "card", name: "벚꽃길", what: "분홍 벚꽃 터널", price: 400, icon: "🌸", tone: ["#ffe4ef", "#ffd0e3"] },
];

export const itemOf = (id: string) => SHOP_ITEMS.find((i) => i.id === id);

export type ShopPrefs = {
  /** 지금까지 쓴 보석 */
  spent: number;
  owned: string[];
  wear: Partial<Record<WearSlot, string>>;
  /** 부스터를 켠 공부 날짜 */
  boost: string[];
};
export const EMPTY_SHOP: ShopPrefs = { spent: 0, owned: [], wear: {}, boost: [] };

const SLOTS: WearSlot[] = ["title", "flame", "party", "sound", "card"];

export function parseShop(raw: unknown): ShopPrefs | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const owned = Array.isArray(r.owned) ? [...new Set(r.owned.filter((x): x is string => typeof x === "string" && !!itemOf(x) && !itemOf(x)!.consumable))] : [];
  const w = (r.wear ?? {}) as Record<string, unknown>;
  const wear: ShopPrefs["wear"] = {};
  for (const s of SLOTS) if (typeof w[s] === "string" && owned.includes(w[s] as string) && itemOf(w[s] as string)?.cat === s) wear[s] = w[s] as string;
  const boost = Array.isArray(r.boost) ? [...new Set(r.boost.filter((d): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d)))].sort().slice(-60) : [];
  const spent = typeof r.spent === "number" && Number.isFinite(r.spent) ? Math.max(0, Math.floor(r.spent)) : 0;
  return { spent, owned, wear, boost };
}

// ── 보석 버는 법 ──
export const GEM_PER_STONE = 5;
export const GEM_PER_DAY = 10;
export const GEM_PER_WEEK_STREAK = 50;

export type GemSource = { stonesByDay: Record<string, number>; keptDays: number; best: number };
export type Wallet = { earned: number; spent: number; gems: number; parts: { stones: number; days: number; streak: number; boost: number } };

/** 돌 하나 5 · 연속일로 친 날 10 · 최고 연속 7일마다 50 · 부스터 날의 돌은 2배 */
export function walletOf(src: GemSource, shop: ShopPrefs): Wallet {
  const boostDays = new Set(shop.boost);
  let stones = 0;
  let boost = 0;
  for (const [day, n] of Object.entries(src.stonesByDay)) {
    stones += n * GEM_PER_STONE;
    if (boostDays.has(day)) boost += n * GEM_PER_STONE;
  }
  const days = src.keptDays * GEM_PER_DAY;
  const streak = Math.floor(src.best / 7) * GEM_PER_WEEK_STREAK;
  const earned = stones + boost + days + streak;
  return { earned, spent: shop.spent, gems: Math.max(0, earned - shop.spent), parts: { stones, days, streak, boost } };
}

/** 오늘의 특가: 날짜로 고른 꾸미기 하나 30% 할인 (매일 바뀜, 모두 같음) */
export function dealOf(today: string): { id: string; price: number } {
  const pool = SHOP_ITEMS.filter((i) => !i.consumable);
  const n = [...today].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) >>> 0;
  const item = pool[n % pool.length];
  return { id: item.id, price: Math.round((item.price * 0.7) / 10) * 10 };
}

export const priceOf = (id: string, today: string) => {
  const d = dealOf(today);
  return d.id === id ? d.price : (itemOf(id)?.price ?? Infinity);
};

export type BuyError = "unknown" | "owned" | "poor" | "boosted" | "full";

/** 사기 (서버에서 부름): 성공하면 새 상점 기록 + 휴식권이면 rest +1 */
export function buy(shop: ShopPrefs, id: string, gems: number, today: string, restExtra: number): { ok: true; shop: ShopPrefs; restExtra: number } | { ok: false; error: BuyError } {
  const item = itemOf(id);
  if (!item) return { ok: false, error: "unknown" };
  const price = priceOf(id, today);
  if (!item.consumable && shop.owned.includes(id)) return { ok: false, error: "owned" };
  if (id === "boost" && shop.boost.includes(today)) return { ok: false, error: "boosted" };
  if (id === "rest" && restExtra >= 20) return { ok: false, error: "full" };
  if (gems < price) return { ok: false, error: "poor" };
  const next: ShopPrefs = { ...shop, spent: shop.spent + price };
  if (id === "boost") next.boost = [...shop.boost, today].sort().slice(-60);
  else if (!item.consumable) {
    next.owned = [...shop.owned, id];
    // 처음 산 꾸미기는 바로 끼워 준다
    next.wear = { ...shop.wear, [item.cat]: id };
  }
  return { ok: true, shop: next, restExtra: id === "rest" ? restExtra + 1 : restExtra };
}

/** 끼우기/빼기 (가진 것만) */
export function wear(shop: ShopPrefs, slot: WearSlot, id: string | null): ShopPrefs {
  if (id && (!shop.owned.includes(id) || itemOf(id)?.cat !== slot)) return shop;
  const w = { ...shop.wear };
  if (id) w[slot] = id;
  else delete w[slot];
  return { ...shop, wear: w };
}

export const BUY_ERROR_TEXT: Record<BuyError, string> = {
  unknown: "없는 물건이에요",
  owned: "이미 가지고 있어요",
  poor: "보석이 모자라요",
  boosted: "오늘은 이미 부스터를 켰어요",
  full: "휴식권은 20장까지만 모을 수 있어요",
};

/** 불꽃 색 (Flame 컴포넌트) */
export const FLAME_COLORS: Record<string, { outer: string; inner: string } | "rainbow"> = {
  "f-blue": { outer: "#1cb0f6", inner: "#bfeaff" },
  "f-purple": { outer: "#a560f0", inner: "#ecd9ff" },
  "f-green": { outer: "#58cc02", inner: "#d7ffb8" },
  "f-rainbow": "rainbow",
};
