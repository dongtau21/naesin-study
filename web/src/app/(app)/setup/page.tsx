import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageFrame } from "@/components/PageFrame";
import { LoadingState } from "@/components/states/LoadingState";
import { currentSetupStep } from "@/lib/server/setupState";
import { SetupUnavailable } from "./SetupUnavailable";

/** /setup always continues where the person left off. */
export default function SetupPage() {
  return (
    <PageFrame kind="pushed">
      <Suspense fallback={<LoadingState />}>
        <Resume />
      </Suspense>
    </PageFrame>
  );
}

async function Resume() {
  const step = await currentSetupStep();
  if (!step) return <SetupUnavailable />;
  redirect(`/setup/${step}`);
}
