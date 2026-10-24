// 앱 둘러보기 (사용설명서 B, 시안 10-24): 처음 들어온 날 한 번 + 설정 → 사용설명서에서 다시.
// 고른 캐릭터 말투 그대로 (VOICE·buddies.ts): 치이카와는 거의 말을 못 해서 (괄호) 속마음, 우사기는 외침 + (괄호), 모몽가는 제멋대로.
import type { BuddyId } from "./buddies";
import type { DemoKind } from "./whatsNew";

export type TourSlide = { id: string; title: string; demo: DemoKind; say: Record<BuddyId, string>; href: string; go: string };

export const TOUR: TourSlide[] = [
  {
    id: "today",
    title: "오늘 할 일",
    demo: "today",
    href: "/plan",
    go: "오늘 할 일 보기",
    say: {
      hachiware: "홈 위 '오늘 3/6' 줄을 누르면 오늘 할 돌이 쭉 나와~ 다음 돌에 '지금 하기'만 누르면 돼! 다 끝내면 100%!",
      chiikawa: "후…! (홈 위 '오늘' 줄을 누르면… 오늘 할 돌이 있어… '지금 하기'만 누르면 돼…!)",
      usagi: "야하!! (홈 위 '오늘' 줄 → '지금 하기' → 100%!!) 우라!",
      momonga: "홈 위 '오늘' 줄 눌러! 거기 '지금 하기'만 누르면 되잖아! 다 하면 나 칭찬해!",
    },
  },
  {
    id: "plan",
    title: "하루 분량",
    demo: "plan",
    href: "/plan",
    go: "분량 정하기",
    say: {
      hachiware: "'분량'에서 과목마다 막대기를 밀면 1회독 끝나는 날이 바로 나와~ 시험 2주 전보다 늦으면 빨갛게 알려 줄게!",
      chiikawa: "와아…? (막대기를 밀면… 언제 끝나는지 보여… 늦으면 빨개져…!)",
      usagi: "후웅…! (막대기 쭉! 빨개지면 위험!!) 하아?!",
      momonga: "막대기 밀어 봐! 빨개지면 늦은 거야! 늦는 거 싫어 싫어!",
    },
  },
  {
    id: "study",
    title: "공부 화면 · 미니 채팅",
    demo: "minichat",
    href: "/",
    go: "공부하러 가기",
    say: {
      hachiware: "돌 하나 = 개념 몇 쪽 + 바로 확인 문제! 모르면 💬 눌러서 물어봐~ '이런 문제 3개 더'도 돼!",
      chiikawa: "……! (모르면… 💬 눌러서 물어봐도 돼… 혼나지 않아…)",
      usagi: "우라!! (모르면 💬!! 문제 더 달라고 해!!)",
      momonga: "모르면 💬 눌러! 혼자 끙끙대는 거 싫어! 물어보는 게 더 귀엽잖아!",
    },
  },
  {
    id: "ai",
    title: "가운데 AI 탭",
    demo: "assistant",
    href: "/teacher",
    go: "AI한테 말해 보기",
    say: {
      hachiware: "가운데 AI 탭에 말만 하면 돼~ \"오늘은 적게\", \"한국사 빈칸 나중에\"! 바뀐 건 카드로 보여 주고, 맘에 안 들면 되돌리기~",
      chiikawa: "후…! (AI 탭에 말하면… 바꿔 줘… 싫으면 되돌리기…!)",
      usagi: "야하!! (AI 탭에 말하면 다 바뀜!! 되돌리기도 됨!!)",
      momonga: "AI 탭에 시키기만 해! \"오늘 적게\"! 맘에 안 들면 되돌려! 다 내 맘대로!",
    },
  },
  {
    id: "photo",
    title: "사진·필기 넣기",
    demo: "photo",
    href: "/teacher",
    go: "사진 보내기",
    say: {
      hachiware: "문제집·필기 사진을 AI 탭에 보내면 어느 단원인지 알아서 봐 줘~ 단원에 넣기, 풀어 줘, 벼락치기 중에 고르면 끝!",
      chiikawa: "와아…! (사진을 보내면… 어느 단원인지 알아봐 줘…)",
      usagi: "우라!! (사진 찰칵 → 단원에 쏙!!)",
      momonga: "사진 보내! 어느 단원인지는 AI가 알아서 해! 나는 귀찮은 거 싫어!",
    },
  },
  {
    id: "cram",
    title: "벼락치기",
    demo: "cram",
    href: "/teacher",
    go: "벼락치기 만들기",
    say: {
      hachiware: "\"내일까지 토씨 하나 안 틀리고 외워야 해\"라고 하면 빈칸 → 순서 → 복원 → 본문암기 돌다리가 생겨! 어떻게든 되라ー!!",
      chiikawa: "와ㅏ…ㅏ…! (내일 시험이어도… 벼락치기 돌다리가 있어…!)",
      usagi: "우라라라!! (벼락치기!! 빈칸 순서 복원 암기!!)",
      momonga: "내일 시험이야?! 싫어 싫어… 그래도 벼락치기 돌다리 만들어 줄게!",
    },
  },
  {
    id: "friends",
    title: "친구 · 대결",
    demo: "duel",
    href: "/friends",
    go: "친구 화면 가기",
    say: {
      hachiware: "친구한테 이번 주 대결 신청! 공부 시간이랑 맞힌 문제로 겨뤄~ 놀고 있는 친구는 콕 찔러 줘!",
      chiikawa: "후…! (친구랑 같이 하면… 덜 무서워…)",
      usagi: "하아?! (친구한테 지면 안 됨!! 찌르기!!)",
      momonga: "친구한테 지는 거 싫어 싫어! 대결 신청해! 놀고 있으면 콕 찔러!",
    },
  },
  {
    id: "notify",
    title: "독촉 알림",
    demo: "notify",
    href: "/settings",
    go: "알림 켜기",
    say: {
      hachiware: "설정 → 알림에서 켜면 학교 끝나고 남은 돌을 알려 줘~ 순한맛·매운맛·선넘는맛! 공부 시작하면 멈춰!",
      chiikawa: "……! (알림은… 순한맛으로 해도 돼…)",
      usagi: "야하!! (선넘는맛!! 우라!!)",
      momonga: "알림 켜! 내가 매일 찾아갈 거야! 선넘는맛도 있어! 흥!",
    },
  },
  {
    id: "rest",
    title: "휴식권 · 상점",
    demo: "shop",
    href: "/shop",
    go: "상점 구경하기",
    say: {
      hachiware: "아픈 날엔 휴식권! 한 달 2장 무료라 🔥 연속일이 안 끊겨~ 공부하면 💎 보석이 쌓이고 상점에서 불꽃 색, 칭호도 살 수 있어!",
      chiikawa: "와아…! (아픈 날엔 쉬어도 돼… 🔥은 그대로야… 💎 모으면 예쁜 거 살 수 있어…)",
      usagi: "후웅…! (쉬는 날 🎫!! 💎 모아서 무지개 불꽃!!) 야하!",
      momonga: "보석 모아서 예쁜 거 사! 나 무지개 불꽃 갖고 싶어! 아픈 날엔 휴식권 써도 돼!",
    },
  },
  {
    id: "admission",
    title: "입시 · 대학 찾기",
    demo: "admission",
    href: "/admission",
    go: "입시 화면 가기",
    say: {
      hachiware: "기록 탭 → 입시에서 내신 계산기, 대학 찾기, 수시 진단, 정시 예측까지! 입결은 출처랑 같이 보여 줄게~",
      chiikawa: "후…! (내 성적이면… 어느 대학인지… 같이 찾아보자…)",
      usagi: "우라!! (내신 계산!! 대학 찾기!! 합격 가능성!!)",
      momonga: "내 성적으로 어느 대학 가는지 궁금하지? 입시 화면 가 봐! 빨리!",
    },
  },
];

export const TOUR_KEY = "tour-seen";
