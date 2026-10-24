"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { TOUR_KEY } from "@/lib/tour";

/** 앱 둘러보기를 아직 안 봤으면 홈에 처음 왔을 때 한 번 데려간다 (기기에도 적어 둬서 저장이 실패해도 또 안 끌려감). */
export function TourGate() {
  const path = usePathname();
  const router = useRouter();
  useEffect(() => {
    if (path !== "/") return;
    try {
      if (localStorage.getItem(TOUR_KEY)) return;
      localStorage.setItem(TOUR_KEY, "1");
    } catch {
      return;
    }
    const t = setTimeout(() => router.push("/tour?first=1"), 700);
    return () => clearTimeout(t);
  }, [path, router]);
  return null;
}
