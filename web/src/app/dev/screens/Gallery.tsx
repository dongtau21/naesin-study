"use client";

import { PageFrame } from "@/components/PageFrame";
import { TabBar } from "@/components/TabBar";
import { TopBar } from "@/components/TopBar";
import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";
import { LoadingState } from "@/components/states/LoadingState";
import { OfflineView } from "@/components/states/OfflineCover";
import { SettingsScreen } from "@/app/(app)/settings/SettingsScreen";
import { PrivacyScreen } from "@/app/(app)/setup/privacy/PrivacyScreen";
import { KeyScreen } from "@/app/(app)/setup/key/KeyScreen";
import { ScheduleScreen } from "@/app/(app)/setup/schedule/ScheduleScreen";
import { ExamScreen } from "@/app/(app)/setup/exam/ExamScreen";
import { DoneScreen } from "@/app/(app)/setup/done/DoneScreen";
import type { Slot } from "@/lib/schedule";

const SAMPLE_SLOTS: Slot[] = [
  { day: "mon", start: "08:00", end: "16:30", kind: "school", label: "학교" },
  { day: "mon", start: "18:00", end: "22:00", kind: "academy", label: "영어학원" },
  { day: "mon", start: "22:30", end: "23:30", kind: "self", label: "자습" },
  { day: "mon", start: "00:30", end: "07:00", kind: "sleep", label: "취침" },
  { day: "tue", start: "08:00", end: "16:30", kind: "school", label: "학교" },
  { day: "tue", start: "19:00", end: "22:00", kind: "academy", label: "과학학원" },
];
const TODAY = "2026-10-18";

const noop = () => {};

export function Gallery({ name }: { name: string }) {
  switch (name) {
    case "setup-privacy":
      return <PageFrame kind="pushed"><PrivacyScreen /></PageFrame>;
    case "setup-key":
      return <PageFrame kind="pushed"><KeyScreen /></PageFrame>;
    case "setup-schedule":
      return <PageFrame kind="pushed"><ScheduleScreen /></PageFrame>;
    case "setup-schedule-result":
      return <PageFrame kind="pushed"><ScheduleScreen initialText="학교 8시~4시 반" initialSlots={SAMPLE_SLOTS} /></PageFrame>;
    case "setup-exam":
      return <PageFrame kind="pushed"><ExamScreen today={TODAY} /></PageFrame>;
    case "setup-subjects":
      return <PageFrame kind="pushed"><ExamScreen today={TODAY} initialPage={2} /></PageFrame>;
    case "setup-done":
      return <PageFrame kind="pushed"><DoneScreen /></PageFrame>;
    case "home-exam":
      return (
        <Tab current="/">
          <TopBar school="경성고" grade={2} exam={{ name: "2학기 기말고사", dday: 18 }} />
          <EmptyState title="시험 준비 끝" body="다음 업데이트에서 교과서와 필기를 올리면 AI가 시험까지의 길을 만들어요." action={{ label: "시험 바꾸기", href: "/setup/exam" }} />
        </Tab>
      );
    case "home-empty":
      return (
        <Tab current="/">
          <TopBar school="경성고" grade={2} />
          <EmptyState
            title="시험부터 등록해요"
            body="시험 날짜와 범위를 알려주면 AI가 오늘 할 공부를 정해줘요."
            action={{ label: "시험 등록하기", href: "/setup" }}
          />
        </Tab>
      );
    case "cards-empty":
      return (
        <Tab current="/cards">
          <EmptyState title="아직 카드가 없어요" body="공부를 시작하면 외울 카드가 여기에 쌓여요." action={{ label: "시험 등록하기", href: "/setup" }} />
        </Tab>
      );
    case "notes-empty":
      return (
        <Tab current="/notes">
          <EmptyState title="아직 틀린 게 없어요" body="틀린 문제와 막힌 개념이 과목별로 모여요." action={{ label: "시험 등록하기", href: "/setup" }} />
        </Tab>
      );
    case "records-empty":
      return (
        <Tab current="/records">
          <EmptyState title="시험을 등록하면 진도가 보여요" action={{ label: "시험 등록하기", href: "/setup" }} />
        </Tab>
      );
    case "settings":
      return (
        <PageFrame kind="pushed">
          <SettingsScreen me={{ name: "김경성", school: "경성고", grade: 2 }} prefs={{ sound: true }} version="0.1.0" />
        </PageFrame>
      );
    case "error":
      return (
        <PageFrame kind="pushed">
          <ErrorState onRetry={noop} />
        </PageFrame>
      );
    case "error-tab":
      return (
        <Tab current="/cards">
          <ErrorState onRetry={noop} />
        </Tab>
      );
    case "loading":
      return (
        <PageFrame kind="pushed">
          <LoadingState />
        </PageFrame>
      );
    case "offline":
      return <OfflineView onRetry={noop} />;
    case "not-found":
      return (
        <PageFrame kind="pushed">
          <EmptyState title="없는 화면이에요" body="주소가 바뀌었거나 지워진 화면이에요." action={{ label: "홈으로", href: "/", back: true }} />
        </PageFrame>
      );
    case "setup":
      return (
        <PageFrame kind="pushed">
          <EmptyState
            title="처음 설정은 다음 업데이트에서 열려요"
            body="시험 날짜·과목·범위를 넣는 화면을 만들고 있어요."
            action={{ label: "홈으로", onClick: noop }}
          />
        </PageFrame>
      );
    default:
      return <p>unknown screen: {name}</p>;
  }
}

function Tab({ current, children }: { current: string; children: React.ReactNode }) {
  return (
    <>
      <PageFrame kind="tab">{children}</PageFrame>
      <TabBar current={current} />
    </>
  );
}
