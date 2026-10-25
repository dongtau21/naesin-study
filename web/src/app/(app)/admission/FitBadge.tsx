"use client";

import type { CSSProperties } from "react";
import { FIT_COLOR, type Fit } from "@/lib/admission";
import ipsi from "./ipsi.module.css";

/** 판정 알약 (5단계 색 + %) */
export function FitBadge({ fit, chance }: { fit?: Fit; chance?: number }) {
  if (!fit) return null;
  return (
    <span className={ipsi.fit} style={{ "--c": FIT_COLOR[fit] } as CSSProperties}>
      {fit}
      {typeof chance === "number" && <span className={ipsi.num}>{chance}%</span>}
    </span>
  );
}
