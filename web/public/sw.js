// 알림 전용 서비스 워커 (오프라인 캐시는 안 함). lib/notify.ts → api/push/tick 이 보낸 걸 띄운다.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  let d = {};
  try {
    d = e.data ? e.data.json() : {};
  } catch {
    d = { body: e.data ? e.data.text() : "" };
  }
  // 앱 아이콘 숫자 = 오늘 남은 돌 (되는 기기만)
  const badge =
    typeof d.badge === "number" && self.navigator.setAppBadge
      ? (d.badge > 0
          ? self.navigator.setAppBadge(d.badge)
          : self.navigator.clearAppBadge()
        ).catch(() => {})
      : null;
  e.waitUntil(
    Promise.all([
      badge,
      self.registration.showNotification(d.title || "경성을 명문고로", {
        body: d.body || "",
        icon: "/icons/icon-192.png",
        badge: "/icons/favicon-32.png",
        tag: d.tag || "naesin",
        data: { url: d.url || "/" },
      }),
    ]),
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "/";
  e.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((list) => {
        for (const c of list) {
          if ("focus" in c) {
            c.navigate(url).catch(() => {});
            return c.focus();
          }
        }
        return self.clients.openWindow(url);
      }),
  );
});
