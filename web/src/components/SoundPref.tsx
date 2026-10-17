"use client";

import { useEffect } from "react";
import { setSoundEnabled } from "@/lib/sound";

/** Applies the saved sound setting when the app opens. */
export function SoundPref({ on }: { on: boolean }) {
  useEffect(() => setSoundEnabled(on), [on]);
  return null;
}
