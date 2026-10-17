"use client";

import { usePathname } from "next/navigation";
import { ErrorState } from "@/components/states/ErrorState";
import { TAB_PATHS } from "@/components/TabBar";
import styles from "./error.module.css";

export default function AppError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const onTab = (TAB_PATHS as readonly string[]).includes(usePathname());
  return (
    <div className={onTab ? styles.tab : styles.pushed} data-tab-room={onTab || undefined}>
      <ErrorState onRetry={() => retry()} />
    </div>
  );
}
