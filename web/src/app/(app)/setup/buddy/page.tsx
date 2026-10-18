import { Suspense } from "react";
import { PageFrame } from "@/components/PageFrame";
import { LoadingState } from "@/components/states/LoadingState";
import { isBuddyId } from "@/lib/buddies";
import { getMyProfile } from "@/lib/profile-server";
import { BuddyScreen } from "./BuddyScreen";

export default function BuddyPage({ searchParams }: PageProps<"/setup/buddy">) {
  return (
    <PageFrame kind="pushed">
      <Suspense fallback={<LoadingState />}>
        <WithChoice searchParams={searchParams} />
      </Suspense>
    </PageFrame>
  );
}

async function WithChoice({ searchParams }: Pick<PageProps<"/setup/buddy">, "searchParams">) {
  const [{ edit }, me] = await Promise.all([searchParams, getMyProfile()]);
  const current = (me?.prefs as { buddy?: unknown } | undefined)?.buddy;
  return <BuddyScreen initial={isBuddyId(current) ? current : null} edit={edit === "1"} />;
}
