import { Suspense } from "react";
import { PageFrame } from "@/components/PageFrame";
import { LoadingState } from "@/components/states/LoadingState";
import { getExamRanges } from "@/lib/server/materials";
import { UploadScreen } from "./UploadScreen";

export default function NewMaterialPage() {
  return (
    <PageFrame kind="pushed">
      <Suspense fallback={<LoadingState />}>
        <WithRanges />
      </Suspense>
    </PageFrame>
  );
}

async function WithRanges() {
  return <UploadScreen ranges={await getExamRanges()} />;
}
