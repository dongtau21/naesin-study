import { Suspense } from "react";
import { PageFrame } from "@/components/PageFrame";
import { LoadingState } from "@/components/states/LoadingState";
import { ReadScreen } from "./ReadScreen";

export default function MaterialPage({ params }: PageProps<"/materials/[id]">) {
  return (
    <PageFrame kind="pushed">
      <Suspense fallback={<LoadingState />}>
        <WithId params={params} />
      </Suspense>
    </PageFrame>
  );
}

async function WithId({ params }: Pick<PageProps<"/materials/[id]">, "params">) {
  const { id } = await params;
  return <ReadScreen id={id} />;
}
