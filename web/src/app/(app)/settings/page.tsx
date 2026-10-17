import { Suspense } from "react";
import { PageFrame } from "@/components/PageFrame";
import { LoadingState } from "@/components/states/LoadingState";
import { parsePrefs } from "@/lib/prefs";
import { getMyProfile } from "@/lib/profile-server";
import pkg from "../../../../package.json";
import { SettingsScreen } from "./SettingsScreen";

export default function SettingsPage() {
  return (
    <PageFrame kind="pushed">
      <Suspense fallback={<LoadingState />}>
        <SettingsData />
      </Suspense>
    </PageFrame>
  );
}

async function SettingsData() {
  const me = await getMyProfile();
  return (
    <SettingsScreen
      me={{ name: me?.name ?? null, school: me?.school ?? null, grade: me?.grade ?? null }}
      prefs={parsePrefs(me?.prefs)}
      version={pkg.version}
    />
  );
}
