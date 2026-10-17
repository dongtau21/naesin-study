import { Suspense, type ReactNode } from "react";
import { AppChrome } from "@/components/AppChrome";
import { SoundPref } from "@/components/SoundPref";
import { StatusWatch } from "@/components/StatusWatch";
import { OfflineCover } from "@/components/states/OfflineCover";
import { parsePrefs } from "@/lib/prefs";
import { getMyProfile } from "@/lib/profile-server";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <div data-app-content>{children}</div>
      <AppChrome />
      <StatusWatch />
      <OfflineCover />
      <Suspense fallback={null}>
        <PrefsLoader />
      </Suspense>
    </>
  );
}

async function PrefsLoader() {
  const me = await getMyProfile();
  return <SoundPref on={parsePrefs(me?.prefs).sound} />;
}
