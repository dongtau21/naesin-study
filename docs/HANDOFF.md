# 인수인계 — 2026-10-18 저녁

> **공부 흐름은 `docs/curriculum-v2.md`가 절대 기준** (사용자가 정한 18단계 순서). 압축 뒤 공부 화면 작업 전에 반드시 먼저 읽기.

## 지금 상태 (main = 배포됨, 작업 브랜치 m4a-path = main과 같음)
- DB 0001~0010 실행·검사 PASS. 새 SQL은 `web/supabase/migrations/00NN_*.sql` + `web/supabase/tests/00NN_*_rls.sql`, 사용자에게 클립보드(PowerShell `Get-Content -Raw -Encoding utf8 | Set-Clipboard`)로 전달 → Run → PASS 확인 후 배포.
- 앱에 있는 것: 로그인·승인, 앱 뼈대(누름 반응·탭 즉시·30초 화면 캐시·서울 서버), 처음 설정(친구 고르기 → 개인정보 → AI 키 → 일과 → 시험 → 내 상태 설문 → 끝), 자료 올리기·AI 읽기(범위만), 문제 은행(이중 검사·실패 개념 12시간 쉼), 오늘 계획(인트로·레버·듀오링고 길), **문제 화면(M4b)**, **카드·오답 노트(M5)**.
- 캐릭터: `src/lib/buddies.ts`(성격·대사, 원작 말버릇 확인), 그림 112장 `src/assets/buddies/<id>/<mood>-kN.png` → `node web/scripts/gen-buddy-pictures.mjs`로 표 재생성. 자르는 도구는 scratchpad의 cutout.cs / gridcut.cs (사용자가 준 자료는 **전부** 처리할 것).
- 디자인 기준: `docs/design-reference.md` (듀오링고·토스 참고, 사용자 피드백). 둥근 글꼴 NanumSquareRound EB(제목·판정·버튼), 탭 화면 하늘 배경.

## 사용자가 원하는 것 (이번 주 안에 전부, 늦어도 다음 주)
순서: ① ~~문제 화면~~ ② ~~카드·오답~~ ③ **알림**(캐릭터 말투 독설, 앱 아이콘 숫자, 연속일·휴식권) ④ **AI 선생님**(고른 캐릭터 말투, 힌트 1·2·답) ⑤ **친구**(그룹·찌르기·퀘스트·순위표·대결·피드, 이거 끝나면 친구들에게 공개) ⑥ **보상·상점**(보석, 꾸미기, 휴식권) ⑦ 수행평가 관리, 성적 분석(점수→등급 예측·약점), 설정 전체, 기록 탭, 마감.
- M4b 남은 것: 내 실력 확인(placement, prefs.start === "placement"), 본문암기 5단계, 난이도 자동(90%↑ 어렵게 / 60%↓ 보강), 완료 두 단계(15분=연속 유지 / 전부=완주), 워밍업 복습 돌.
- 위젯·라이브 액티비티는 PWA로 불가 → 앱 아이콘 배지 + 푸시로 대체 (사용자에게 설명함).

## 전체 큰 틀
- **작업 전 `docs/feature-tree.md`부터 본다** (대단원 → 소단원 → 잔가지, ✅/🟡/❌). 기능을 끝낼 때마다 거기 표시를 고친다.

## 작업 규칙
- 매 단계: 테스트 → 구현 → `npx vitest run` → `npx next typegen`(두 번) → `npx tsc --noEmit` → `npx eslint src` → `npm run build` → `npx playwright test` → 커밋(Co-Authored-By + Claude-Session) → main fast-forward → push.
- PowerShell 배열 안에서 `'a'+"`n"+'b'` 문자열 합치기 금지(요소가 쪼개짐). 여러 줄 교체는 Edit 도구.
- 저장 후 화면 이동 전 `router.refresh()` (staleTimes.dynamic=30).
