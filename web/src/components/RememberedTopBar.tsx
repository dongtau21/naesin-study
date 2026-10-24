"use client";

import { useEffect, useSyncExternalStore } from "react";
import { examSummary } from "@/lib/setup";
import { TopBar } from "./TopBar";

export type TopInfo = {
  school: string | null;
  grade: number | null;
  exam: { name: string; exam_date: string } | null;
  streak?: { count: number; today: boolean; gems?: number; flame?: string } | null;
};

const KEY = "topbar:v1";
let memory: TopInfo | null | undefined;

function read(): TopInfo | null {
  if (memory !== undefined) return memory;
  try {
    const raw = localStorage.getItem(KEY);
    memory = raw ? (JSON.parse(raw) as TopInfo) : null;
  } catch {
    memory = null;
  }
  return memory;
}

function remember(info: TopInfo) {
  memory = info;
  try {
    localStorage.setItem(KEY, JSON.stringify(info));
  } catch {}
}

/** Logging out forgets the last school line so the next person never sees it. */
export function forgetTopBar() {
  memory = null;
  try {
    localStorage.removeItem(KEY);
  } catch {}
}

const noSubscribe = () => () => {};

/**
 * The home top bar. With `info` (fresh from the server) it shows and remembers it; without it
 * (while the server is still answering) it shows what it remembered, so the line is there from the start.
 */
export function RememberedTopBar({ info }: { info?: TopInfo }) {
  const cached = useSyncExternalStore(noSubscribe, read, () => null);
  const shown = info ?? cached;

  useEffect(() => {
    if (info) remember(info);
  }, [info]);

  return <TopBar school={shown?.school} grade={shown?.grade} exam={shown ? examSummary(shown.exam, new Date()) : null} streak={shown?.streak} />;
}

/** For tests. */
export function resetTopBarMemory() {
  memory = undefined;
}
