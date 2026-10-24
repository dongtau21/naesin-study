"use client";

import { Gem } from "./TopBar";
import styles from "./FeatureArt.module.css";

// 업데이트 창 시연·앱 둘러보기에 같이 쓰는 그림 (휴식권 · 상점 · 입시). 움직임은 CSS만.

export function RestArt() {
  return (
    <div className={styles.art}>
      <div className={styles.row}>
        <span className={styles.ticket}>🎫</span>
        <div>
          <b>오늘은 쉬기</b>
          <small>이번 달 2장 남음 · 🔥 12일 그대로</small>
        </div>
        <em className={styles.chip}>쓰기</em>
      </div>
      <div className={styles.night}>
        <small>22:30 알림</small>
        <b>오늘 하루 쉬어 갈래?</b>
        <span>5분만 하기 · 휴식권 쓰기</span>
      </div>
    </div>
  );
}

export function ShopArt() {
  return (
    <div className={styles.art}>
      <p className={styles.gems}>
        <Gem size={22} /> 1,240
      </p>
      <div className={styles.shelf}>
        {[
          { i: "🔥", n: "파란 불꽃", t: ["#e3f6ff", "#bfe9ff"] },
          { i: "👑", n: "수석 후보", t: ["#fff7cc", "#ffe777"] },
          { i: "🎆", n: "불꽃놀이", t: ["#e9e6ff", "#cfc8ff"] },
          { i: "🎫", n: "휴식권", t: ["#e3f6ff", "#c8ecff"] },
        ].map((x, k) => (
          <span key={x.n} style={{ background: `linear-gradient(135deg, ${x.t[0]}, ${x.t[1]})`, animationDelay: `${k * 0.25}s` }}>
            <i>{x.i}</i>
            <small>{x.n}</small>
          </span>
        ))}
      </div>
      <p className={styles.earn}>돌 하나 5 · 공부한 날 10 · 7일 연속 50</p>
    </div>
  );
}

export function AdmissionArt() {
  return (
    <div className={styles.art}>
      <div className={styles.big}>
        <small>내 평균 (5등급제)</small>
        <b>1.86</b>
        <small>9등급제로 치면 약 2.4</small>
      </div>
      {[
        { n: "부산대 수학교육", c: "2.28", f: "적정", col: "#1cb0f6", p: 58 },
        { n: "부경대 수학과", c: "3.10", f: "안정", col: "#58cc02", p: 92 },
      ].map((r) => (
        <div key={r.n} className={styles.univ}>
          <span>{r.n}</span>
          <b>{r.c}</b>
          <em style={{ background: r.col }}>{r.f}</em>
          <i>
            <i style={{ width: `${r.p}%`, background: r.col }} />
          </i>
        </div>
      ))}
    </div>
  );
}
