"use client";

import { useEffect, useState } from "react";
import { PREP, TOOLS, type Tab } from "./tools";
import ipsi from "./ipsi.module.css";

/** 한 단계에 걸리는 시간 (움직임 줄이기 켠 사람은 더 짧게) */
const STEP_MS = 420;

/**
 * 메뉴를 열 때 잠깐 보이는 준비 화면 (10-25 사용자: "조금 로딩하는 척도"): 바이브온 분석 화면처럼
 * 보라 고리 + 도구 아이콘 + 단계가 하나씩 ✓ 되고 막대가 찬다. 다 차면 onDone.
 */
export function Prep({
  tab,
  onDone,
}: {
  tab: Exclude<Tab, "home">;
  onDone: () => void;
}) {
  const steps = PREP[tab];
  const tool = TOOLS.find((t) => t.id === tab)!;
  const [k, setK] = useState(0);

  useEffect(() => {
    const fast = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ms = fast ? 150 : STEP_MS;
    const t = setInterval(() => setK((x) => x + 1), ms);
    const done = setTimeout(onDone, ms * (steps.length + 1));
    return () => {
      clearInterval(t);
      clearTimeout(done);
    };
  }, [steps.length, onDone]);

  return (
    <section className={ipsi.prep} aria-live="polite" aria-busy="true">
      <div className={ipsi.prepRing}>
        <span aria-hidden="true">{tool.icon}</span>
      </div>
      <b>{tool.name} 준비 중</b>
      <ol>
        {steps.map((s, i) => (
          <li
            key={s}
            data-done={i < k || undefined}
            data-on={i === k || undefined}
          >
            {s}
          </li>
        ))}
      </ol>
      <i className={ipsi.prepBar} aria-hidden="true">
        <i style={{ width: `${Math.min(100, (k / steps.length) * 100)}%` }} />
      </i>
    </section>
  );
}
