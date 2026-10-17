import { PageFrame } from "@/components/PageFrame";
import { EmptyState } from "@/components/states/EmptyState";

export default function RecordsPage() {
  return (
    <PageFrame kind="tab">
      <EmptyState title="시험을 등록하면 진도가 보여요" action={{ label: "시험 등록하기", href: "/setup" }} />
    </PageFrame>
  );
}
