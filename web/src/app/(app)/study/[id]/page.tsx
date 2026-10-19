import { connection } from "next/server";
import { Suspense } from "react";
import { PageFrame } from "@/components/PageFrame";
import { EmptyState } from "@/components/states/EmptyState";
import { LoadingState } from "@/components/states/LoadingState";
import { listNotes } from "@/lib/server/packNotes";
import { getPack, previousPack } from "@/lib/server/packs";
import { apiUser } from "@/lib/server/session";
import { PackSession } from "./PackSession";

export default function PackPage({ params, searchParams }: PageProps<"/study/[id]">) {
  return (
    <PageFrame kind="pushed">
      <Suspense fallback={<LoadingState />}>
        <WithPack params={params} searchParams={searchParams} />
      </Suspense>
    </PageFrame>
  );
}

async function WithPack({ params, searchParams }: Pick<PageProps<"/study/[id]">, "params" | "searchParams">) {
  await connection();
  const [{ id }, { start, stage }] = await Promise.all([params, searchParams]);
  const pack = getPack(decodeURIComponent(id));
  if (!pack) return <EmptyState title="이 공부 팩을 찾지 못했어요" action={{ label: "홈으로", href: "/", back: true }} />;
  const prev = previousPack(pack.id);
  const me = await apiUser();
  const mine = me ? await listNotes(me, pack.id) : [];
  return <PackSession pack={pack} mine={mine} prev={prev ? { id: prev.id, title: prev.title } : null} startAt={start === "wrongs" ? "wrongs" : typeof stage === "string" && /^\d+$/.test(stage) ? Number(stage) : undefined} />;
}
