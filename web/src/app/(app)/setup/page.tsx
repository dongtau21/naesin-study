import { PageFrame } from "@/components/PageFrame";
import { BackHomeState } from "./BackHomeState";

export default function SetupPage() {
  return (
    <PageFrame kind="pushed">
      <BackHomeState />
    </PageFrame>
  );
}
