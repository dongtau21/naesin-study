import Link from "next/link";
import { PushLink } from "./PushLink";
import { Flame } from "./Streak";
import styles from "./TopBar.module.css";

/** "경성고등학교" / "경성 고등학교" → "경성고 1학년" (fits one line, reads like people say it). */
export function schoolLine(school?: string | null, grade?: number | null) {
  if (!school || !grade) return "";
  return `${school.trim().replace(/\s*고등학교$/, "고")} ${grade}학년`;
}

/** School line + settings. Without a readable profile the settings icon still shows (logout lives there). */
export function TopBar({
  school,
  grade,
  exam,
  streak,
}: {
  school?: string | null;
  grade?: number | null;
  exam?: { name: string; dday: number } | null;
  /** 연속일 (grey until today counts) */
  streak?: { count: number; today: boolean } | null;
}) {
  return (
    <header className={styles.bar}>
      <div>
        <p className={styles.school}>{schoolLine(school, grade)}</p>
        {exam && (
          <p className={styles.exam}>
            <span>{exam.name.split(" ").pop()}</span> <b>{exam.dday === 0 ? "D-day" : `D-${exam.dday}`}</b>
          </p>
        )}
      </div>
      <div className={styles.right}>
        {streak && (
          <Link
            href="/records"
            className={styles.streak}
            data-lit={streak.today || undefined}
            aria-label={`${streak.count}일 연속${streak.today ? "" : ", 오늘 아직"}`}
          >
            <Flame lit={streak.today} size={24} />
            <b>{streak.count}</b>
          </Link>
        )}
        <PushLink href="/settings" aria-label="설정" className={styles.icon}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinejoin="round"
              d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM19.4 13a7.6 7.6 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-1.7-1L15 3.5h-4l-.4 2.5a7.6 7.6 0 0 0-1.7 1l-2.4-1-2 3.4L6.6 11a7.6 7.6 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 0 0 1.7 1l.4 2.5h4l.4-2.5a7.6 7.6 0 0 0 1.7-1l2.4 1 2-3.4z"
            />
          </svg>
        </PushLink>
      </div>
    </header>
  );
}
