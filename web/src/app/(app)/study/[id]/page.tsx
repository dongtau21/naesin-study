import { connection } from "next/server";
import { Suspense } from "react";
import { PageFrame } from "@/components/PageFrame";
import { EmptyState } from "@/components/states/EmptyState";
import { LoadingState } from "@/components/states/LoadingState";
import { listNotes } from "@/lib/server/packNotes";
import { getPack, previousPack } from "@/lib/server/packs";
import { getProject } from "@/lib/server/projects";
import { getReview } from "@/lib/server/reviewPacks";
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
  const me = await apiUser();
  const pid = decodeURIComponent(id);
  // 공부 팩, 아니면 내 돌다리 (AI 어시스턴트가 만든 것: p-<id>)
  const pack = getPack(pid) ?? (me ? ((await getProject(me, pid)) ?? (await getReview(me, pid))) : null);
  if (!pack) return <EmptyState title="이 돌다리를 찾지 못했어요" body="지웠거나 아직 만들어지지 않았어요." action={{ label: "홈으로", href: "/", back: true }} />;
  const prev = pack.cram ? null : previousPack(pack.id);
  const mine = me && !pack.cram ? await listNotes(me, pack.id) : [];
  return <PackSession pack={pack} mine={mine} prev={prev ? { id: prev.id, title: prev.title } : null} startAt={start === "wrongs" ? "wrongs" : typeof stage === "string" && /^\d+$/.test(stage) ? Number(stage) : undefined} />;
}
