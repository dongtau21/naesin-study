import { PageFrame } from "@/components/PageFrame";
import { DoneScreen } from "./DoneScreen";

export default function DonePage() {
  return (
    <PageFrame kind="pushed">
      <DoneScreen />
    </PageFrame>
  );
}
