"use client";

import { useEffect } from "react";
import { setSoundEnabled } from "@/lib/sound";
import type { ShopPrefs } from "@/lib/shop";
import { setWear } from "@/lib/wear";

/** Applies the saved sound setting (and the shop's 꾸미기: 소리·완주 축하) when the app opens. */
export function SoundPref({ on, wear }: { on: boolean; wear?: ShopPrefs["wear"] }) {
  useEffect(() => setSoundEnabled(on), [on]);
  const sig = JSON.stringify(wear ?? {});
  useEffect(() => setWear(JSON.parse(sig) as ShopPrefs["wear"]), [sig]);
  return null;
}
