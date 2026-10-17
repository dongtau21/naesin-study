# 기술 확인 — 계획대로 되나?

> 2026-10-17 조사. 대부분 3자 자료라 **만들기 직전에 공식 페이지로 한 번 더 확인**할 것.

## 한눈에

| 항목 | 결론 | 위험도 |
|---|---|---|
| 아이폰 웹앱 푸시 알림 | **된다.** 단 홈 화면에 추가한 상태에서만 | 중 — 가끔 알림 구독이 풀린다는 보고 |
| 애플펜슬 손글씨 (웹) | **된다.** 펜 입력 구분·필압·고속 샘플링 지원 | 중 — 펜과 손가락 동시 입력 제한 |
| Gemini 무료 | **된다.** Flash 계열 무료. 한도는 자료마다 다름 | 중 — 한도가 작으면 Claude로 대체 |
| Claude 비용 | 월 2천~5천 원 예상 (Haiku 5.5 기준 추정) | 낮음 |
| Supabase 무료 | **된다.** 혼자 쓰기엔 넉넉 | 중 — **7일 안 쓰면 일시정지** |
| 모의고사 문제 | EBSi에서 문제지·정답·해설강의 공개 | 낮음 — 공식 채널에서만 받기 |

---

## 1. 아이폰 웹앱 푸시 알림

- iOS·iPadOS **16.4부터** 홈 화면 웹앱에서 푸시 가능. 사파리 탭에서 연 상태에선 안 됨.
- 조건
  - 홈 화면에 추가된 상태
  - manifest에 `display: standalone`
  - **사용자가 버튼을 눌러서** 알림 권한 허용 (자동 팝업 X)
- 주의: 안드로이드보다 안정성이 떨어짐. 알림 구독이 이유 없이 사라지는 사례 보고 있음.
- 👉 **대책**: 앱을 열 때마다 알림 구독 상태를 확인하고 풀렸으면 다시 연결. 설정 화면에 "알림 잘 오고 있음 ✅" 표시. 우사기 독설 알림이 핵심 기능이라 이건 꼭 챙김.

## 2. 애플펜슬 손글씨

- 사파리는 애플펜슬을 손가락과 구분되는 **펜 입력**으로 인식 (2019~).
- 획을 매끄럽게 그리는 데 필요한 고속 입력 수집 기능도 2024년에 iOS 사파리에 추가됨.
- 주의
  - 애플펜슬 Pro에서 선이 각지게 그려진다는 보고 있음 → 획 보정 처리 필요
  - 펜으로 쓰는 중엔 손가락 입력이 막힘 → 쓰기 영역과 버튼 영역을 분리하면 문제없음
  - iPadOS의 "손글씨를 텍스트로 바꾸기(Scribble)"와 충돌 가능 → 쓰기 칸에서는 꺼두기
- 👉 **결론**: 서술형 손글씨 칸은 가능. 쓴 걸 이미지로 AI에 보내서 읽고 채점. 실제 아이패드에서 초기에 테스트 필수.

## 3. Gemini 무료 한도

- Flash 계열은 무료 사용 가능. Pro 계열은 2026년 4월부터 무료에서 빠짐.
- 하루 요청 수는 자료마다 **20회 ~ 1,500회**로 크게 엇갈림. 정확한 값은 AI Studio의 한도 페이지에서만 확인 가능.
- 무료 등급은 입력 내용이 Google 서비스 개선에 쓰일 수 있음 (교과서·필기 정도라 큰 문제 없음).
- 👉 **대책**: 하루 20회밖에 안 되면 → 사진·PDF 읽기를 하루치 한 번에 묶어서 보내기. 그래도 모자라면 Claude Haiku 5.5로 전부 처리해도 월 1만 원 안.

## 4. Claude 비용 (Anthropic 공식 가격 기준 추정)

| 모델 | 입력 / 출력 (100만 토큰당) | 용도 |
|---|---|---|
| Haiku 5.5 | $0.10 / $0.50 | 선생님 채팅, 문제 생성, 채점 |
| Sonnet 5.5 | $2 / $10 | 기출 분석, 커리큘럼 설계 (가끔) |

- 매일 사진 10장 + 하루치 생성 + 채팅 → 하루 약 10~30원
- 👉 월 2천~5천 원 예상. 실제 사용량을 앱 안에 표시하고 1만 원에서 자동 차단.

## 5. Supabase (기기 간 동기화 + 로그인)

- 무료: 프로젝트 2개, DB 500MB, 파일 저장 1GB.
- ⚠️ **7일 동안 아무도 안 쓰면 프로젝트가 일시정지됨.** 다시 켜는 데 시간이 걸림.
  - 매일 쓰는 앱이라 평소엔 문제없음. **시험 끝나고 1주일 쉬면 멈춤.**
  - 👉 **대책**: 매일 자동으로 한 번 접속하는 예약 작업(무료)으로 깨워두기.
- 저장 1GB 주의: 필기 사진을 원본으로 쌓으면 한 학기에 넘칠 수 있음 → 올릴 때 자동으로 줄여서 저장.

## 6. 모의고사·EBS 자료

- EBSi: 학력평가 직후 **문제지·정답지·해설강의를 무료 공개**. 회원가입 후 고교 강의 무료 수강 가능.
- 평가원(수능·6월/9월 모의평가) 시험지도 공식 홈페이지에서 공개.
- 지난 회차 전체를 한 번에 받을 수 있는지는 확인 못 함.
- 👉 **결론**: 앱이 인터넷에서 자동으로 긁어오는 대신, **사용자가 공식 사이트에서 받은 PDF를 올리는 방식**이 안전. 앱은 "이 회차 받아와" 하고 링크만 안내.
- 시중 문제집은 사진으로 올린 것만 사용 (공유 X, 본인 학습용).

---

## 출처
- [PWA iOS Limitations and Safari Support](https://www.magicbell.com/blog/pwa-ios-limitations-safari-support-complete-guide)
- [PWA Push Notifications on iOS in 2026](https://webscraft.org/blog/pwa-pushspovischennya-na-ios-u-2026-scho-realno-pratsyuye?lang=en)
- [iOS special requirements for web push](https://pushpad.xyz/blog/ios-special-requirements-for-web-push-notifications)
- [WebKit Bug 277185 — getCoalescedEvents (iOS)](https://bugs.webkit.org/show_bug.cgi?id=277185)
- [WebKit Bug 193945 — pen pointer events](https://bugs.webkit.org/show_bug.cgi?id=193945)
- [Apple Forums — Pointer events with Apple Pencil Pro](https://developer.apple.com/forums/thread/776468)
- [Apple Forums — Scribble missing PointerEvents](https://developer.apple.com/forums/thread/662874)
- [Gemini API rate limits (공식)](https://ai.google.dev/gemini-api/docs/rate-limits)
- [Gemini API Free Tier (Oct 2026)](https://klymentiev.com/blog/gemini-api-free-tier)
- [Gemini Free Tier Limits](https://www.scriptbyai.com/gemini-api-free-tier-limits/)
- [Supabase free tier limits 2026](https://automationatlas.io/answers/supabase-free-tier-limits-2026/)
- [Supabase Pricing 2026 Guide](https://www.jetadmin.io/blog/supabase-pricing-2026-guide-to-plans-limits-and-real-world-costs/)
- [EBSi 학력평가 서비스 기사](https://www.fnnews.com/news/202305090946048778)
- [EBSi 이용 안내](https://www.ebsi.co.kr/ebs/pot/poth/RetrieveHelpBgnGud.ebs)
