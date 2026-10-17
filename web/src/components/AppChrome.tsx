"use client";

import { usePathname } from "next/navigation";
import { TAB_PATHS, TabBar } from "./TabBar";

/** The tab bar shows only on the four tab screens, not on pushed screens like settings. */
export function AppChrome() {
  const pathname = usePathname();
  return (TAB_PATHS as readonly string[]).includes(pathname) ? <TabBar /> : null;
}
