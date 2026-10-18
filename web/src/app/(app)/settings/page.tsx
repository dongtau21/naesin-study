import { Suspense } from "react";
import { PageFrame } from "@/components/PageFrame";
import { LoadingState } from "@/components/states/LoadingState";
import { parsePrefs } from "@/lib/prefs";
import { getMyProfile } from "@/lib/profile-server";
import pkg from "../../../../package.json";
import { amAdmin, listPeople } from "@/lib/server/people";
import { apiUser } from "@/lib/server/session";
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
  const [me, user] = await Promise.all([getMyProfile(), apiUser()]);
  const admin = user && (await amAdmin(user)) ? { waiting: (await listPeople(user)).filter((p) => p.status === "pending").length } : null;
  const key = user ? await myKey(user) : null;
  return (
    <SettingsScreen
      me={{ name: me?.name ?? null, school: me?.school ?? null, grade: me?.grade ?? null }}
      prefs={parsePrefs(me?.prefs)}
      version={pkg.version}
      admin={admin}
      aiKey={key ? { last4: key.last4 as string, shared: Boolean(key.shared) } : null}
    />
  );
}

/** My key's last 4 and sharing choice (before migration 0015 there is no "shared" column: off). */
async function myKey(user: NonNullable<Awaited<ReturnType<typeof apiUser>>>) {
  const withShare = await user.supabase.from("ai_keys").select("last4, shared").eq("user_id", user.userId).maybeSingle();
  if (!withShare.error) return withShare.data;
  const plain = await user.supabase.from("ai_keys").select("last4").eq("user_id", user.userId).maybeSingle();
  return plain.data ? { ...plain.data, shared: false } : null;
}
