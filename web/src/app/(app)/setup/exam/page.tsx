import { PageFrame } from "@/components/PageFrame";
import { studyDate } from "@/lib/setup";
import { ExamScreen } from "./ExamScreen";

export default function ExamPage() {
  return (
    <PageFrame kind="pushed">
      <ExamScreen today={studyDate(new Date())} />
    </PageFrame>
  );
}
