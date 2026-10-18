"use client";

import { addTransitionType, startTransition } from "react";

type Router = { back: () => void; replace: (href: string) => void };

/**
 * Go back with the slide-from-left animation.
 * router.back() only triggers history.back(); Next applies it later in its own popstate transition, so the
 * nav-back type is attached from a popstate listener registered after Next's (its update is pending by then).
 * Opened directly with no history? Go home instead of doing nothing.
 */
export function goBack(router: Router) {
  if (window.history.length > 1) {
    window.addEventListener("popstate", () => startTransition(() => addTransitionType("nav-back")), { once: true });
    router.back();
    return;
  }
  startTransition(() => {
    addTransitionType("nav-back");
    router.replace("/");
  });
}

type Pusher = { push: (href: string) => void };

/** Move deeper (slides in from the right) — for buttons that navigate after doing something. */
export function goForward(router: Pusher, href: string) {
  startTransition(() => {
    addTransitionType("nav-forward");
    router.push(href);
  });
}
