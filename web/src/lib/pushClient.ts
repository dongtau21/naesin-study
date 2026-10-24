"use client";

// 이 기기를 알림 받는 기기로 등록/해제 (public/sw.js + api/push/*).

export type PushSupport = "ok" | "ios-home" | "unsupported";

/** 아이폰·아이패드는 홈 화면에 추가한 앱에서만 알림이 된다 (iOS 16.4+). */
export function pushSupport(): PushSupport {
  if (typeof window === "undefined") return "unsupported";
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return ios && !standalone ? "ios-home" : "unsupported";
  return "ok";
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function registration(): Promise<ServiceWorkerRegistration> {
  const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  return navigator.serviceWorker.ready.then(() => reg);
}

export type SubscribeResult = "ok" | "denied" | "ios-home" | "unsupported" | "setup" | "failed";

export async function subscribePush(): Promise<SubscribeResult> {
  const support = pushSupport();
  if (support !== "ok") return support;
  try {
    const perm = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
    if (perm !== "granted") return "denied";
    const k = (await (await fetch("/api/push/key")).json()) as { ok: boolean; key?: string; reason?: string };
    if (!k.ok || !k.key) return k.reason === "setup" ? "setup" : "failed";
    const reg = await registration();
    const old = await reg.pushManager.getSubscription();
    const sub = old ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(k.key) }));
    const res = (await (await fetch("/api/push/subscribe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(sub.toJSON()) })).json()) as { ok: boolean };
    return res.ok ? "ok" : "setup";
  } catch {
    return "failed";
  }
}

export async function unsubscribePush(): Promise<void> {
  if (pushSupport() !== "ok") return;
  try {
    const reg = await navigator.serviceWorker.getRegistration("/");
    const sub = await reg?.pushManager.getSubscription();
    if (!sub) return;
    await fetch("/api/push/subscribe", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) });
    await sub.unsubscribe();
  } catch {
    // 기기 쪽이 이미 끊겼으면 서버가 다음 발송 때 지운다
  }
}

/** 앱 아이콘 숫자 = 오늘 남은 돌 (홈 화면 앱·되는 기기만, 0이면 지움) */
export function showBadge(left: number): void {
  const nav = navigator as Navigator & { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
  if (!nav.setAppBadge || !nav.clearAppBadge) return;
  void (left > 0 ? nav.setAppBadge(left) : nav.clearAppBadge()).catch(() => {});
}

/** 오늘 상황을 서버에 알려 둠 (알림 문구용). 같은 내용이면 다시 안 보냄. */
export function reportToday(state: { day: string; done: number; total: number; behind: boolean; exam: string | null; rest?: boolean }): void {
  try {
    const sig = JSON.stringify(state);
    if (localStorage.getItem("push-state") === sig) return;
    localStorage.setItem("push-state", sig);
    void fetch("/api/push/state", { method: "POST", headers: { "content-type": "application/json" }, body: sig }).catch(() => localStorage.removeItem("push-state"));
  } catch {
    // 저장소가 막힌 기기: 알림 문구가 덜 정확할 뿐
  }
}
