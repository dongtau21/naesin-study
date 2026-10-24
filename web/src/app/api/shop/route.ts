import { savePrefs } from "@/lib/prefs";
import { EMPTY_REST, ticketsLeft } from "@/lib/rest";
import { getWallet } from "@/lib/server/records";
import { apiUser, json } from "@/lib/server/session";
import { buy, dealOf, EMPTY_SHOP, wear, type WearSlot } from "@/lib/shop";

const SLOTS: WearSlot[] = ["title", "flame", "party", "sound", "card"];

async function state(me: NonNullable<Awaited<ReturnType<typeof apiUser>>>) {
  const w = await getWallet(me);
  const shop = w.prefs.shop ?? EMPTY_SHOP;
  const rest = w.prefs.rest ?? EMPTY_REST;
  return { w, shop, rest, view: { ok: true, wallet: w.wallet, shop, deal: dealOf(w.today), today: w.today, streak: w.streak.count, tickets: ticketsLeft(rest, w.today), boosted: shop.boost.includes(w.today) } };
}

/** 상점: 내 보석(번 것·쓴 것)·가진 것·끼운 것·오늘의 특가 */
export async function GET() {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  return json((await state(me)).view);
}

/** { action: "buy", id } · { action: "wear", slot, id | null } — 보석은 서버가 기록으로 다시 세서 확인 */
export async function POST(request: Request) {
  const me = await apiUser();
  if (!me) return json({ ok: false, reason: "signin" }, 401);
  const b = (await request.json().catch(() => ({}))) as { action?: string; id?: unknown; slot?: unknown };
  const { w, shop, rest } = await state(me);
  if (b.action === "buy" && typeof b.id === "string") {
    const r = buy(shop, b.id, w.wallet.gems, w.today, rest.extra);
    if (!r.ok) return json({ ok: false, reason: r.error });
    const saved = await savePrefs(me.supabase, { ...w.prefs, shop: r.shop, rest: { ...rest, extra: r.restExtra } });
    if (!saved.ok) return json({ ok: false, reason: "failed" });
  } else if (b.action === "wear" && SLOTS.includes(b.slot as WearSlot)) {
    const saved = await savePrefs(me.supabase, { ...w.prefs, shop: wear(shop, b.slot as WearSlot, typeof b.id === "string" ? b.id : null) });
    if (!saved.ok) return json({ ok: false, reason: "failed" });
  } else return json({ ok: false, reason: "invalid" }, 400);
  return json((await state(me)).view);
}
