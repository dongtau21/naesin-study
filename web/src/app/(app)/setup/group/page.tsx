import { Suspense } from "react";
import { PageFrame } from "@/components/PageFrame";
import { LoadingState } from "@/components/states/LoadingState";
import { getMyProfile } from "@/lib/profile-server";
import { apiUser } from "@/lib/server/session";
import { GroupScreen } from "./GroupScreen";

export default function GroupPage({ searchParams }: PageProps<"/setup/group">) {
  return (
    <PageFrame kind="pushed">
      <Suspense fallback={<LoadingState />}>
        <WithGroup searchParams={searchParams} />
      </Suspense>
    </PageFrame>
  );
}

async function WithGroup({ searchParams }: Pick<PageProps<"/setup/group">, "searchParams">) {
  const [{ edit }, profile, me] = await Promise.all([searchParams, getMyProfile(), apiUser()]);
  // who's in my school/grade, and how many shared materials they've already put up
  const [members, shared] = me
    ? await Promise.all([
        me.supabase.rpc("my_group_members"),
        me.supabase.from("materials").select("id", { count: "exact", head: true }).not("group_id", "is", null).neq("owner_id", me.userId),
      ])
    : [null, null];
  return (
    <GroupScreen
      school={profile?.school ?? null}
      grade={(profile?.grade as 1 | 2 | 3 | null) ?? null}
      prefs={profile?.prefs}
      members={members && !members.error ? ((members.data as { name: string }[] | null) ?? []).map((m) => m.name) : null}
      shared={shared?.count ?? 0}
      edit={edit === "1"}
    />
  );
}
