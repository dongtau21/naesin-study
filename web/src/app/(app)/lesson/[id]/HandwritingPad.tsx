"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import styles from "./lesson.module.css";

type Point = { x: number; y: number; p: number };
export type PadHandle = { toJpeg: () => string | null; empty: () => boolean };

/**
 * 서술형 손글씨 칸: Apple Pencil or a finger. Pressure makes the line thicker; a pencil touch ignores the palm.
 * Strokes are kept so 되돌리기 removes the last one; the picture goes to the AI as a JPEG (white background).
 */
export const HandwritingPad = forwardRef<PadHandle, { disabled?: boolean; onChange?: (hasInk: boolean) => void }>(function HandwritingPad({ disabled, onChange }, ref) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<Point[][]>([]);
  const current = useRef<Point[] | null>(null);
  const pencilSeen = useRef(false);
  const [count, setCount] = useState(0);

  function redraw() {
    const c = canvas.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, c.width, c.height);
    const scale = c.width / c.clientWidth;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#1f2430";
    for (const s of [...strokes.current, ...(current.current ? [current.current] : [])]) {
      for (let i = 1; i < s.length; i++) {
        ctx.lineWidth = 1.6 + s[i].p * 2.6;
        ctx.beginPath();
        ctx.moveTo(s[i - 1].x, s[i - 1].y);
        ctx.lineTo(s[i].x, s[i].y);
        ctx.stroke();
      }
      if (s.length === 1) {
        ctx.beginPath();
        ctx.arc(s[0].x, s[0].y, 1.8, 0, Math.PI * 2);
        ctx.fillStyle = "#1f2430";
        ctx.fill();
      }
    }
  }

  // sharp on retina: the canvas follows its CSS size × device pixels
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const fit = () => {
      c.width = Math.round(c.clientWidth * devicePixelRatio);
      c.height = Math.round(c.clientHeight * devicePixelRatio);
      redraw();
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(c);
    return () => ro.disconnect();
  }, []);

  function at(e: React.PointerEvent): Point {
    const r = canvas.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top, p: e.pressure > 0 && e.pointerType === "pen" ? e.pressure : 0.5 };
  }

  function down(e: React.PointerEvent) {
    if (disabled) return;
    if (e.pointerType === "pen") pencilSeen.current = true;
    // once a pencil has written, fingers are the palm
    if (pencilSeen.current && e.pointerType === "touch") return;
    canvas.current!.setPointerCapture(e.pointerId);
    current.current = [at(e)];
    redraw();
  }

  function move(e: React.PointerEvent) {
    if (!current.current) return;
    const events = "getCoalescedEvents" in e.nativeEvent ? (e.nativeEvent as PointerEvent).getCoalescedEvents() : [];
    if (events.length) {
      const r = canvas.current!.getBoundingClientRect();
      for (const ev of events) current.current.push({ x: ev.clientX - r.left, y: ev.clientY - r.top, p: ev.pressure > 0 && ev.pointerType === "pen" ? ev.pressure : 0.5 });
    } else current.current.push(at(e));
    redraw();
  }

  function up() {
    if (!current.current) return;
    strokes.current = [...strokes.current, current.current];
    current.current = null;
    setCount(strokes.current.length);
    onChange?.(true);
    redraw();
  }

  function undo() {
    strokes.current = strokes.current.slice(0, -1);
    setCount(strokes.current.length);
    onChange?.(strokes.current.length > 0);
    redraw();
  }

  function clear() {
    strokes.current = [];
    setCount(0);
    onChange?.(false);
    redraw();
  }

  useImperativeHandle(ref, () => ({
    empty: () => strokes.current.length === 0,
    toJpeg: () => {
      const c = canvas.current;
      if (!c || strokes.current.length === 0) return null;
      // white behind the ink (JPEG has no transparency), at most ~1600px wide
      const scale = Math.min(1, 1600 / c.width);
      const out = document.createElement("canvas");
      out.width = Math.round(c.width * scale);
      out.height = Math.round(c.height * scale);
      const ctx = out.getContext("2d")!;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, out.width, out.height);
      ctx.drawImage(c, 0, 0, out.width, out.height);
      return out.toDataURL("image/jpeg", 0.85);
    },
  }));

  return (
    <div className={styles.pad}>
      <canvas
        ref={canvas}
        className={styles.padCanvas}
        aria-label="손글씨로 답 쓰기"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      />
      {count === 0 && <p className={styles.padHint}>여기에 펜슬이나 손가락으로 써요</p>}
      <div className={styles.padTools}>
        <button type="button" onClick={undo} disabled={disabled || count === 0}>
          되돌리기
        </button>
        <button type="button" onClick={clear} disabled={disabled || count === 0}>
          다 지우기
        </button>
      </div>
    </div>
  );
});
