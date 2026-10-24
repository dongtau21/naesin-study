"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { Party } from "@/components/Party";
import { Flame } from "@/components/Streak";
import { Gem } from "@/components/TopBar";
import { goBack } from "@/lib/nav";
import { playCorrect, setSoundPack } from "@/lib/sound";
import { BUY_ERROR_TEXT, GEM_PER_DAY, GEM_PER_STONE, GEM_PER_WEEK_STREAK, itemOf, SHOP_CATS, SHOP_ITEMS, type ShopCategory, type ShopItem, type ShopPrefs, type Wallet, type WearSlot } from "@/lib/shop";
import { getWear, setWear } from "@/lib/wear";
import styles from "./shop.module.css";

type View = { wallet: Wallet; shop: ShopPrefs; deal: { id: string; price: number }; today: string; streak: number; tickets: { free: number; extra: number; total: number }; boosted: boolean };

const isWorn = (shop: ShopPrefs, it: ShopItem) => it.cat !== "item" && shop.wear[it.cat as WearSlot] === it.id;

/** 상점 (시안 A → 사용자 "다양하고 다채롭게"): 보석 카드 · 오늘의 특가 · 내 가방 · 종류 칩 · 2칸 진열대 · 보석 버는 법 */
export function ShopScreen() {
  const router = useRouter();
  const [view, setView] = useState<View | null>(null);
  const [failed, setFailed] = useState(false);
  const [cat, setCat] = useState<ShopCategory | "all">("all");
  const [ask, setAsk] = useState<ShopItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [party, setParty] = useState<{ kind: string; n: number } | null>(null);

  useEffect(() => {
    let live = true;
    fetch("/api/shop", { cache: "no-store" })
      .then((r) => r.json())
      .then((r: { ok?: boolean } & View) => live && (r?.ok ? setView(r) : setFailed(true)))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2200);
    return () => clearTimeout(t);
  }, [toast]);

  async function post(body: object): Promise<View | null> {
    try {
      const r = (await (await fetch("/api/shop", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })).json()) as { ok: boolean; reason?: string } & View;
      if (!r.ok) {
        setError(BUY_ERROR_TEXT[r.reason as keyof typeof BUY_ERROR_TEXT] ?? "저장하지 못했어요. 다시 눌러 주세요.");
        return null;
      }
      setView(r);
      setWear(r.shop.wear);
      return r;
    } catch {
      setError("인터넷이 끊겼어요. 다시 눌러 주세요.");
      return null;
    }
  }

  async function buy(it: ShopItem) {
    setBusy(true);
    setError(null);
    const r = await post({ action: "buy", id: it.id });
    setBusy(false);
    if (!r) return;
    setAsk(null);
    setToast(it.consumable ? (it.id === "rest" ? "🎫 휴식권이 가방에 들어갔어요" : "⚡ 오늘 보석 2배 켜짐!") : `${it.icon} ${it.name} 장착!`);
    if (it.cat === "party") setParty((p) => ({ kind: it.id, n: (p?.n ?? 0) + 1 }));
    if (it.cat === "sound") playCorrect();
  }

  async function toggleWear(it: ShopItem) {
    if (!view) return;
    setError(null);
    const slot = it.cat as WearSlot;
    const r = await post({ action: "wear", slot, id: isWorn(view.shop, it) ? null : it.id });
    if (r) setToast(isWorn(r.shop, it) ? `${it.icon} ${it.name} 장착!` : `${it.name} 뺐어요`);
  }

  /** 미리 보기: 소리는 한 번 들려주고, 축하는 한 번 쏟아지게 */
  function preview(it: ShopItem) {
    if (it.cat === "sound") {
      setSoundPack(it.id);
      playCorrect();
      setSoundPack(getWear().sound);
    }
    if (it.cat === "party") setParty((p) => ({ kind: it.id, n: (p?.n ?? 0) + 1 }));
  }

  const back = (
    <button type="button" className={styles.back} aria-label="뒤로" onClick={() => goBack(router)}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" d="M15 5l-7 7 7 7" />
      </svg>
    </button>
  );

  if (!view)
    return (
      <div className={styles.screen}>
        <header className={styles.header}>
          {back}
          <h1>상점</h1>
        </header>
        <p className={styles.loading}>{failed ? "상점을 열지 못했어요. 잠시 뒤 다시 와 주세요." : "진열대 정리하는 중…"}</p>
      </div>
    );

  const { wallet, shop, deal } = view;
  const dealItem = itemOf(deal.id)!;
  const priceOf = (it: ShopItem) => (it.id === deal.id ? deal.price : it.price);
  const list = SHOP_ITEMS.filter((it) => cat === "all" || it.cat === cat);
  const owned = (it: ShopItem) => !it.consumable && shop.owned.includes(it.id);

  const card = (it: ShopItem) => {
    const price = priceOf(it);
    const mine = owned(it);
    const worn = isWorn(shop, it);
    const poor = !mine && wallet.gems < price;
    const disabled = it.id === "boost" && view.boosted;
    return (
      <li key={it.id} className={styles.item} data-worn={worn || undefined} style={{ "--t1": it.tone[0], "--t2": it.tone[1] } as CSSProperties}>
        <div className={styles.tile} data-dark={it.id === "c-night" || undefined}>
          {it.cat === "flame" ? (
            <Flame lit size={54} tint={it.id} />
          ) : it.cat === "title" ? (
            <span className={styles.tag}>
              {it.icon} {it.name}
            </span>
          ) : (
            <span className={styles.emoji}>{it.icon}</span>
          )}
          {it.id === deal.id && <em className={styles.sale}>-30%</em>}
          {worn && <em className={styles.wornBadge}>장착 중</em>}
          {(it.cat === "sound" || it.cat === "party") && (
            <button type="button" className={styles.preview} onClick={() => preview(it)} aria-label={`${it.name} 미리 보기`}>
              ▶
            </button>
          )}
        </div>
        <b className={styles.name}>{it.name}</b>
        <small className={styles.what}>{it.what}</small>
        {mine ? (
          <button type="button" className={styles.wear} data-on={worn || undefined} onClick={() => toggleWear(it)}>
            {worn ? "✓ 장착 중" : "장착하기"}
          </button>
        ) : (
          <button type="button" className={styles.buy} data-poor={poor || undefined} disabled={disabled} onClick={() => (setError(null), setAsk(it))}>
            {disabled ? "오늘 켜짐" : (
              <>
                <Gem size={16} mono /> {price}
                {it.id === deal.id && <s>{it.price}</s>}
              </>
            )}
          </button>
        )}
      </li>
    );
  };

  const sheet = ask && (
    <div className={styles.backdrop} role="dialog" aria-modal="true" aria-label="사기" onClick={(e) => e.target === e.currentTarget && setAsk(null)}>
      <div className={styles.sheet}>
        <div className={styles.sheetTile} style={{ "--t1": ask.tone[0], "--t2": ask.tone[1] } as CSSProperties}>
          {ask.cat === "flame" ? <Flame lit size={64} tint={ask.id} /> : <span>{ask.icon}</span>}
        </div>
        <b className={styles.sheetName}>{ask.name}</b>
        <p className={styles.sheetWhat}>{ask.what}</p>
        <p className={styles.sheetMath}>
          <Gem size={18} /> {wallet.gems} → {Math.max(0, wallet.gems - priceOf(ask))}
          {wallet.gems < priceOf(ask) && <span> · {priceOf(ask) - wallet.gems}개 모자라요</span>}
        </p>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <button type="button" className={styles.confirm} onClick={() => buy(ask)} disabled={busy || wallet.gems < priceOf(ask)}>
          {busy ? "사는 중…" : wallet.gems < priceOf(ask) ? "보석이 모자라요" : `💎 ${priceOf(ask)}으로 사기`}
        </button>
        <button type="button" className={styles.cancel} onClick={() => setAsk(null)}>
          다음에
        </button>
      </div>
    </div>
  );

  return (
    <div className={styles.screen}>
      <header className={styles.header}>
        {back}
        <h1>상점</h1>
        <span className={styles.balance}>
          <Gem size={20} /> {wallet.gems}
        </span>
      </header>

      <section className={styles.hero}>
        <div className={styles.heroTop}>
          <span className={styles.heroGem} aria-hidden="true">
            <Gem size={46} />
          </span>
          <div>
            <small>내 보석</small>
            <b>{wallet.gems.toLocaleString()}</b>
          </div>
          {view.boosted && <em className={styles.boostOn}>⚡ 오늘 2배</em>}
        </div>
        <div className={styles.parts}>
          <span>
            돌 <b>+{wallet.parts.stones}</b>
          </span>
          <span>
            공부한 날 <b>+{wallet.parts.days}</b>
          </span>
          <span>
            연속 보너스 <b>+{wallet.parts.streak}</b>
          </span>
          {wallet.parts.boost > 0 && (
            <span>
              부스터 <b>+{wallet.parts.boost}</b>
            </span>
          )}
          <span>
            쓴 보석 <b>−{wallet.spent}</b>
          </span>
        </div>
      </section>

      <button type="button" className={styles.deal} style={{ "--t1": dealItem.tone[0], "--t2": dealItem.tone[1] } as CSSProperties} onClick={() => (owned(dealItem) ? toggleWear(dealItem) : (setError(null), setAsk(dealItem)))}>
        <span className={styles.dealBadge}>오늘의 특가 · 30%</span>
        <span className={styles.dealIcon}>{dealItem.cat === "flame" ? <Flame lit size={52} tint={dealItem.id} /> : dealItem.icon}</span>
        <span className={styles.dealText}>
          <b>{dealItem.name}</b>
          <small>{dealItem.what}</small>
        </span>
        <span className={styles.dealPrice}>
          {owned(dealItem) ? (
            "가지고 있어요"
          ) : (
            <>
              <s>{dealItem.price}</s>
              <b>
                <Gem size={16} /> {deal.price}
              </b>
            </>
          )}
        </span>
      </button>

      <section className={styles.bag} aria-label="내 가방">
        <div>
          <span>🎫</span>
          <b>{view.tickets.total}장</b>
          <small>휴식권</small>
        </div>
        <div>
          <span>⚡</span>
          <b>{view.boosted ? "ON" : "OFF"}</b>
          <small>오늘 부스터</small>
        </div>
        <div>
          <span>🎒</span>
          <b>{shop.owned.length}개</b>
          <small>모은 꾸미기</small>
        </div>
        <div>
          <span>🔥</span>
          <b>{view.streak}일</b>
          <small>연속</small>
        </div>
      </section>

      <div className={styles.cats} role="tablist" aria-label="종류">
        <button type="button" role="tab" aria-selected={cat === "all"} onClick={() => setCat("all")}>
          ✨ 전체
        </button>
        {SHOP_CATS.map((c) => (
          <button key={c.id} type="button" role="tab" aria-selected={cat === c.id} onClick={() => setCat(c.id)}>
            {c.icon} {c.name}
          </button>
        ))}
      </div>

      {(cat === "all" ? SHOP_CATS : SHOP_CATS.filter((c) => c.id === cat)).map((c) => (
        <section key={c.id} className={styles.shelf}>
          <h2>
            {c.icon} {c.name}
            <small>{c.id === "item" ? "쓰면 없어지는 것" : c.id === "title" ? "기록 탭 불꽃 카드 위에" : c.id === "flame" ? "홈 위·기록 탭 불꽃" : c.id === "party" ? "오늘 할당량 100%일 때" : c.id === "sound" ? "문제 맞혔을 때" : "기록 탭 불꽃 카드"}</small>
          </h2>
          <ul className={styles.grid}>{list.filter((it) => it.cat === c.id).map(card)}</ul>
        </section>
      ))}

      <section className={styles.earn}>
        <h2>💎 보석 버는 법</h2>
        <ul>
          <li>
            <span>🪨</span>
            <div>
              <b>돌 하나 끝내기</b>
              <small>개념·문제 한 묶음</small>
            </div>
            <em>+{GEM_PER_STONE}</em>
          </li>
          <li>
            <span>🔥</span>
            <div>
              <b>하루 15분 이상 (연속일)</b>
              <small>휴식권 쓴 날은 빼고</small>
            </div>
            <em>+{GEM_PER_DAY}</em>
          </li>
          <li>
            <span>🏅</span>
            <div>
              <b>7일 연속마다</b>
              <small>최고 기록 기준 · 지금 {view.streak}일</small>
            </div>
            <em>+{GEM_PER_WEEK_STREAK}</em>
          </li>
          <li>
            <span>⚡</span>
            <div>
              <b>부스터 켠 날</b>
              <small>그날 끝낸 돌 보석 2배</small>
            </div>
            <em>×2</em>
          </li>
        </ul>
      </section>

      {sheet && createPortal(sheet, document.body)}
      {toast && (
        <div className={styles.toast} role="status">
          {toast}
        </div>
      )}
      {party && <Party key={party.n} kind={party.kind} />}
    </div>
  );
}
