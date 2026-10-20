// "이번 업데이트" 소식: 업데이트마다 맨 위에 한 묶음을 더한다 (사용자 규칙: 보이는 기능은 소식 + 사용 시연과 함께 낸다).
// 앱을 열면 아직 안 본 최신 묶음이 공지처럼 한 번 뜨고, 설정 → 업데이트 소식에서 다시 볼 수 있다.

/** Which looping demo plays on a slide (components/WhatsNew.tsx). */
export type DemoKind = "assistant" | "cram" | "minichat" | "notes" | "exam";

/** announce = 앱을 열면 공지처럼 자동으로 뜸. 사용자가 "업데이트 띄워"라고 할 때만 true (자잘한 업데이트로 친구들 피곤하지 않게). */
export type Release = { id: string; date: string; title: string; announce?: boolean; items: { demo: DemoKind; title: string; body: string }[] };

export const RELEASES: Release[] = [
  {
    id: "2026-10-20",
    announce: false,
    date: "10월 20일",
    title: "AI가 내 돌다리를 직접 바꿔요",
    items: [
      { demo: "assistant", title: "말하면 바로 바뀌는 AI", body: "\"오늘 어려운 문제 많이\", \"이 돌 다시 할래\", \"이 단원 범위 아니야\" — 가운데 AI 탭에 말만 하면 돌다리가 그 자리에서 바뀌어요." },
      { demo: "cram", title: "⚡ 벼락치기 돌다리", body: "파일·사진을 주고 \"내일까지 토씨 하나 안 틀리고 외워야 해\"라고 쓰면, 원문 그대로 빈칸 → 순서 → 복원 → 본문암기 돌다리가 생겨요." },
      { demo: "minichat", title: "공부 중에 문제를 더 만들어 줘요", body: "문제 화면의 💬에서 \"이런 문제 3개 더 어렵게\"라고 하면 바로 만들어서 그 단계에 넣어 줘요. 문제집 사진을 \"2-4에 넣어 줘\"도 돼요." },
      { demo: "notes", title: "오답 노트가 팩 오답을 모아요", body: "팩에서 틀린 문제가 오답 노트에 단원별로 모이고, 다시 풀어서 맞히면 빠져요. 팩을 처음부터 다시 해도 안 사라져요." },
      { demo: "exam", title: "시험 D-7 직전 모드", body: "시험 일주일 전부터 홈에 직전 모드가 떠요. 못 고친 오답 먼저 + 범위 전체에서 고르게 40문제 모의고사를 만들어 줘요." },
    ],
  },
];

export const SEEN_KEY = "whats-new-seen";
export const OPEN_EVENT = "open-whats-new";
