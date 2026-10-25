"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import styles from "./TabBar.module.css";

export const TAB_PATHS = ["/", "/cards", "/teacher", "/notes", "/admission", "/records"] as const;

const TABS = [
  {
    href: "/",
    label: "홈",
    icon: <path fill="currentColor" d="M3 11l9-8 9 8v10h-6v-6H9v6H3z" />,
  },
  {
    href: "/cards",
    label: "카드",
    icon: (
      <g fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round">
        <rect x="4" y="6" width="12" height="15" rx="2" />
        <path d="M8 3h10a2 2 0 0 1 2 2v13" />
      </g>
    ),
  },
  {
    // AI 선생님: talk, give materials, "이거 나온대"
    href: "/teacher",
    label: "AI 선생님",
    icon: (
      <g fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round">
        <path d="M4 5h16v11H10l-5 4v-4H4z" />
        <path d="M12 7.6l.9 1.9 2 .3-1.5 1.4.4 2-1.8-1-1.8 1 .4-2-1.5-1.4 2-.3z" fill="currentColor" stroke="none" />
      </g>
    ),
  },
  {
    href: "/notes",
    label: "노트",
    icon: (
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M5 4h14v16H5zM9 9h6M9 13h6M9 17h3"
      />
    ),
  },
  {
    // 입시 센터 (10-25 사용자: "밑에 메뉴바에 새 칸 — 수시 관련 다 넣어 두기")
    href: "/admission",
    label: "입시",
    icon: (
      <g fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinejoin="round" strokeLinecap="round">
        <path d="M2 9.5 12 4.5l10 5-10 5z" />
        <path d="M6 11.6v4.6c3 2.6 9 2.6 12 0v-4.6" />
        <path d="M22 9.5v5.5" />
      </g>
    ),
  },
  {
    href: "/records",
    label: "기록",
    icon: <path fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" d="M5 20V10M12 20V4M19 20v-7" />,
  },
];

export function TabBar({ current }: { current?: string } = {}) {
  const routePath = usePathname();
  const pathname = current ?? routePath;
  // The tapped tab lights up at once, before the screen arrives. Once the route changes, the route decides.
  const [tapped, setTapped] = useState<{ from: string; to: string } | null>(null);
  const shown = tapped && tapped.from === pathname ? tapped.to : pathname;

  return (
    <nav className={styles.bar} aria-label="탭">
      {TABS.map((tab) => {
        const active = shown === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-label={tab.label}
            aria-current={active ? "page" : undefined}
            className={styles.tab}
            onClick={() => setTapped({ from: pathname, to: tab.href })}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {tab.icon}
            </svg>
          </Link>
        );
      })}
    </nav>
  );
}
