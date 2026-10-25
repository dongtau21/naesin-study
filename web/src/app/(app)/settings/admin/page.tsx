import { connection } from "next/server";
import { Suspense } from "react";
import { PageFrame } from "@/components/PageFrame";
import { EmptyState } from "@/components/states/EmptyState";
import { LoadingState } from "@/components/states/LoadingState";
import { getActivity, getAllMaterials } from "@/lib/server/admin";
import { amAdmin, listPeople } from "@/lib/server/people";
import { listReports } from "@/lib/server/reports";
import { apiUser } from "@/lib/server/session";
import { AdminScreen } from "./AdminScreen";

export default function AdminPage() {
  return (
    <PageFrame kind="pushed">
      <Suspense fallback={<LoadingState />}>
        <WithData />
      </Suspense>
    </PageFrame>
  );
}

async function WithData() {
  await connection();
  const me = await apiUser();
  if (!me || !(await amAdmin(me))) return <EmptyState title="관리하는 사람만 볼 수 있어요" action={{ label: "돌아가기", href: "/settings", back: true }} />;
  const [people, activity, materials, reports] = await Promise.all([listPeople(me), getActivity(me), getAllMaterials(me), listReports(me).catch(() => [])]);
  return <AdminScreen waiting={people.filter((p) => p.status === "pending").length} activity={activity} materials={materials} reports={reports} />;
}
