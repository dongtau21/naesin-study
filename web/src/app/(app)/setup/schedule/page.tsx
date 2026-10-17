import { PageFrame } from "@/components/PageFrame";
import { ScheduleScreen } from "./ScheduleScreen";

export default function SchedulePage() {
  return (
    <PageFrame kind="pushed">
      <ScheduleScreen />
    </PageFrame>
  );
}
