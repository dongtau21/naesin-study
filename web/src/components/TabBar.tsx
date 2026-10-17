"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./TabBar.module.css";

export const TAB_PATHS = ["/", "/cards", "/notes", "/records"] as const;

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
    href: "/records",
    label: "기록",
    icon: <path fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" d="M5 20V10M12 20V4M19 20v-7" />,
  },
];

export function TabBar({ current }: { current?: string } = {}) {
  const routePath = usePathname();
  const pathname = current ?? routePath;

  return (
    <nav className={styles.bar} aria-label="탭">
      {TABS.map((tab) => {
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-label={tab.label}
            aria-current={active ? "page" : undefined}
            className={styles.tab}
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
