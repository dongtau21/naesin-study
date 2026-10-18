import { Suspense } from "react";
import { PageFrame } from "@/components/PageFrame";
import { LoadingState } from "@/components/states/LoadingState";
import { KeyScreen } from "./KeyScreen";

export default function KeyPage({ searchParams }: PageProps<"/setup/key">) {
  return (
    <PageFrame kind="pushed">
      <Suspense fallback={<LoadingState />}>
        <WithMode searchParams={searchParams} />
      </Suspense>
    </PageFrame>
  );
}

/** `?edit=1` from 설정: after connecting, go back there instead of on to the next setup step. */
async function WithMode({ searchParams }: Pick<PageProps<"/setup/key">, "searchParams">) {
  const { edit } = await searchParams;
  return <KeyScreen edit={edit === "1"} />;
}
