import { PageFrame } from "@/components/PageFrame";
import { listPacks } from "@/lib/server/packs";
import { StudyPath } from "./StudyPath";

/** 공부 팩 목록: 과목마다 학교 진도 순서대로 쌓인 길. */
export default function StudyPage() {
  return (
    <PageFrame kind="pushed">
      <StudyPath packs={listPacks()} />
    </PageFrame>
  );
}
