import { connection } from "next/server";
import { Suspense } from "react";
import { PageFrame } from "@/components/PageFrame";
import { EmptyState } from "@/components/states/EmptyState";
import { LoadingState } from "@/components/states/LoadingState";
import { getPack, previousPack } from "@/lib/server/packs";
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
  const [{ id }, { start }] = await Promise.all([params, searchParams]);
  const pack = getPack(decodeURIComponent(id));
  if (!pack) return <EmptyState title="이 공부 팩을 찾지 못했어요" action={{ label: "공부 팩 목록", href: "/study", back: true }} />;
  const prev = previousPack(pack.id);
  return <PackSession pack={pack} prev={prev ? { id: prev.id, title: prev.title } : null} startAt={start === "wrongs" ? "wrongs" : undefined} />;
}
