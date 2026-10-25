import { PageFrame } from "@/components/PageFrame";
import { AdmissionScreen } from "./AdmissionScreen";

/**
 * 입시 탭 (10-24 사용자: "대학 찾기를 메인 서비스처럼", 10-25: 아래 탭바에 새 칸): 내신 계산기 · 대학 찾기 · 수시 진단 · 정시 예측 · 관심 대학.
 * 대학어디가·대입닷컴·이대로·스카이트랙·바이브온이 하는 일을 공개 자료 검색 + 규칙 계산으로. ?tab=univ 처럼 바로 열기.
 */
export default function AdmissionPage() {
  return (
    <PageFrame kind="tab" wide>
      <AdmissionScreen />
    </PageFrame>
  );
}
