"use client";

import { useEffect, useState, type CSSProperties } from "react";
import styles from "./Party.module.css";

const PIECES: Record<string, string[]> = {
  "p-stars": ["⭐", "✨", "🌟"],
  "p-hearts": ["💖", "💗", "💕"],
  "p-sakura": ["🌸", "🌸", "💮"],
};
const CONFETTI = ["#58cc02", "#1cb0f6", "#ff9600", "#ce82ff", "#ffc800", "#ff4b4b"];

/**
 * 완주 축하 (상점에서 산 효과): 화면 위에 한 번 쏟아지고 사라진다. 누를 수 없음(밑의 버튼을 가리지 않게).
 * 불꽃놀이는 가운데서 터지는 원, 나머지는 위에서 떨어진다.
 */
export function Party({ kind }: { kind?: string }) {
  const [on, setOn] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setOn(false), 3200);
    return () => clearTimeout(t);
  }, []);
  if (!kind || !on) return null;
  const n = 28;
  if (kind === "p-fireworks")
    return (
      <div className={styles.layer} aria-hidden="true">
        {[0, 1, 2, 3].map((b) => (
          <span key={b} className={styles.burst} style={{ left: `${18 + b * 22}%`, top: `${20 + (b % 2) * 18}%`, animationDelay: `${b * 0.35}s` } as CSSProperties}>
            {Array.from({ length: 12 }, (_, i) => (
              <i key={i} style={{ "--a": `${i * 30}deg`, background: CONFETTI[(i + b) % CONFETTI.length] } as CSSProperties} />
            ))}
          </span>
        ))}
      </div>
    );
  return (
    <div className={styles.layer} aria-hidden="true">
      {Array.from({ length: n }, (_, i) => {
        const x = (i * 37) % 100;
        const delay = ((i * 13) % 10) / 10;
        const dur = 2 + ((i * 7) % 10) / 10;
        const spin = (i % 2 ? 1 : -1) * (180 + ((i * 47) % 360));
        const style = { left: `${x}%`, animationDelay: `${delay}s`, animationDuration: `${dur}s`, "--spin": `${spin}deg`, "--drift": `${((i * 29) % 60) - 30}px` } as CSSProperties;
        return kind === "p-confetti" ? (
          <i key={i} className={styles.paper} style={{ ...style, background: CONFETTI[i % CONFETTI.length] }} />
        ) : (
          <span key={i} className={styles.emoji} style={style}>
            {(PIECES[kind] ?? PIECES["p-stars"])[i % 3]}
          </span>
        );
      })}
    </div>
  );
}
