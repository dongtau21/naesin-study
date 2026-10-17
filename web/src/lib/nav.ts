"use client";

import { addTransitionType, startTransition } from "react";

type Router = { back: () => void; replace: (href: string) => void };

/** Go back with the slide-from-left animation. Opened directly (no history)? Go home instead of doing nothing. */
export function goBack(router: Router) {
  startTransition(() => {
    addTransitionType("nav-back");
    if (window.history.length > 1) router.back();
    else router.replace("/");
  });
}
