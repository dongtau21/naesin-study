"use client";

import { useEffect } from "react";

const PRESSABLE = 'button, a[href], [role="button"], label, summary';
/** A quick tap still shows the press long enough to see (iOS drops :active on fast taps). */
export const MIN_HOLD_MS = 110;
/** Moving the finger this far means scrolling, not pressing. */
const MOVE_CANCEL_PX = 10;

/**
 * Marks whatever the finger is on with [data-pressed] for the whole touch, so every button and row
 * can sink like Toss/Duolingo. Released presses linger MIN_HOLD_MS so even a flick is visible.
 */
export function installPressFeedback(doc: Document = document) {
  let pressed: Element | null = null;
  let startedAt = 0;
  let startX = 0;
  let startY = 0;

  function clear(el: Element, wait: number) {
    if (wait <= 0) el.removeAttribute("data-pressed");
    else setTimeout(() => el.removeAttribute("data-pressed"), wait);
  }

  function down(e: Event) {
    const p = e as PointerEvent;
    if (p.button !== undefined && p.button > 0) return;
    const el = (p.target as Element | null)?.closest?.(PRESSABLE);
    if (!el || el.matches(':disabled, [aria-disabled="true"]')) return;
    if (pressed) clear(pressed, 0);
    pressed = el;
    startedAt = performance.now();
    startX = p.clientX;
    startY = p.clientY;
    el.setAttribute("data-pressed", "");
  }

  function move(e: Event) {
    const p = e as PointerEvent;
    if (pressed && Math.hypot(p.clientX - startX, p.clientY - startY) > MOVE_CANCEL_PX) cancel();
  }

  function up() {
    if (!pressed) return;
    clear(pressed, MIN_HOLD_MS - (performance.now() - startedAt));
    pressed = null;
  }

  function cancel() {
    if (!pressed) return;
    clear(pressed, 0);
    pressed = null;
  }

  const opts = { passive: true, capture: true } as const;
  doc.addEventListener("pointerdown", down, opts);
  doc.addEventListener("pointermove", move, opts);
  doc.addEventListener("pointerup", up, opts);
  doc.addEventListener("pointercancel", cancel, opts);
  doc.addEventListener("scroll", cancel, opts);
  return () => {
    doc.removeEventListener("pointerdown", down, opts);
    doc.removeEventListener("pointermove", move, opts);
    doc.removeEventListener("pointerup", up, opts);
    doc.removeEventListener("pointercancel", cancel, opts);
    doc.removeEventListener("scroll", cancel, opts);
  };
}

export function PressFeedback() {
  useEffect(() => installPressFeedback(), []);
  return null;
}
