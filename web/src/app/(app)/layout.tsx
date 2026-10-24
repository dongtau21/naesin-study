import { Suspense, type ReactNode } from "react";
import { AppChrome } from "@/components/AppChrome";
import { BuddyProvider } from "@/components/Mascot";
import { SoundPref } from "@/components/SoundPref";
import { TourGate } from "@/components/TourGate";
import { StatusWatch } from "@/components/StatusWatch";
import { LiteNotice } from "@/components/LiteNotice";
import { PokeNotice } from "@/components/PokeNotice";
import { WhatsNew } from "@/components/WhatsNew";
import { OfflineCover } from "@/components/states/OfflineCover";
import { parsePrefs } from "@/lib/prefs";
import { getMyProfile } from "@/lib/profile-server";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <Suspense fallback={<div data-app-content>{children}</div>}>
        <WithBuddy>{children}</WithBuddy>
      </Suspense>
      {/* usePathname is URL data: keep it inside a boundary so pages with ids can prerender their shell. */}
      <Suspense fallback={null}>
        <AppChrome />
      </Suspense>
      <StatusWatch />
      <OfflineCover />
      <LiteNotice />
      <PokeNotice />
      <WhatsNew />
      <Suspense fallback={null}>
        <PrefsLoader />
      </Suspense>
    </>
  );
}

/** The chosen buddy reaches every Mascot on every screen. */
async function WithBuddy({ children }: { children: ReactNode }) {
  const me = await getMyProfile();
  return (
    <BuddyProvider buddy={parsePrefs(me?.prefs).buddy}>
      <div data-app-content>{children}</div>
    </BuddyProvider>
  );
}

async function PrefsLoader() {
  const me = await getMyProfile();
  const prefs = parsePrefs(me?.prefs);
  return (
    <>
      <SoundPref on={prefs.sound} wear={prefs.shop?.wear} />
      {me && !prefs.tour && <TourGate />}
    </>
  );
}
