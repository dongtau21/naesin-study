import { connection } from "next/server";
import { Suspense } from "react";
import { PageFrame } from "@/components/PageFrame";
import { EmptyState } from "@/components/states/EmptyState";
import { LoadingState } from "@/components/states/LoadingState";
import { amAdmin, listPeople } from "@/lib/server/people";
import { apiUser } from "@/lib/server/session";
import { PeopleScreen } from "./PeopleScreen";

export default function PeoplePage() {
  return (
    <PageFrame kind="pushed">
      <Suspense fallback={<LoadingState />}>
        <WithPeople />
      </Suspense>
    </PageFrame>
  );
}

async function WithPeople() {
  await connection();
  const me = await apiUser();
  if (!me || !(await amAdmin(me))) return <EmptyState title="관리하는 사람만 볼 수 있어요" action={{ label: "돌아가기", href: "/settings", back: true }} />;
  return <PeopleScreen people={await listPeople(me)} />;
}
