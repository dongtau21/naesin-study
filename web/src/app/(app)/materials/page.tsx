import { Suspense } from "react";
import { PageFrame } from "@/components/PageFrame";
import { LoadingState } from "@/components/states/LoadingState";
import { getMyMaterials } from "@/lib/server/materials";
import { LibraryHeader } from "./LibraryHeader";
import { LibraryList } from "./LibraryList";

export default function LibraryPage() {
  return (
    <PageFrame kind="pushed">
      <LibraryHeader />
      <Suspense fallback={<LoadingState />}>
        <Rows />
      </Suspense>
    </PageFrame>
  );
}

async function Rows() {
  return <LibraryList rows={await getMyMaterials()} />;
}
