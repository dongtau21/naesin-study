# 10-21 시안 확정분 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 10-20에 Claude가 추가한 화면들(홈 오늘 줄·분량·투두·AI 바꾼 것·업데이트 창·친구 대결/리그)을 10-21에 사용자가 고른 시안대로 다시 만든다. 원래 있던 디자인은 그대로.

**Architecture:** Next.js 16 앱(web/). 계산은 `web/src/lib/plan.ts`(규칙, AI 0번), 화면은 `web/src/app/(app)/DailyPlan.tsx`·`PackPath.tsx`·`plan/`·`teacher/`·`friends/`, 공지는 `web/src/components/WhatsNew.tsx`. AI가 바꾼 것은 새 표 `assistant_changes`(SQL 0025)에 기록하고 되돌린다.

**Tech Stack:** Next.js 16, React, CSS modules, Supabase(RLS), Gemini, vitest + testing-library, Playwright MCP 갤러리 캡처.

**Spec:** `docs/meeting-2026-10-21.md` (결정·원칙·요구서), `docs/superpowers/specs/2026-10-20-daily-plan-design.md` (매일 커리큘럼), 시안 https://claude.ai/artifact/VW9G1njxXgcMUeqTiRN1GH (홈 D · 투두 A + 다 끝냈을 때 · 분량 B + 늦을 때 경고 + 저장할 때 · AI 탭 A/C/사진 · 업데이트 창 B · 친구 A/B).

## Global Constraints

- **원래 있던 것은 건드리지 않는다**: 캐릭터(치이카와·하치와레…)·말투·`Mascot`, 공부 화면(`study/[id]/PackSession.tsx`의 모양, 문제 위 채팅 버튼), AI 탭의 지금 모습(헤더 마스코트·인사·말풍선), 친구 화면 "오늘" 목록·찌르기. 바꾸는 건 10-20에 Claude가 추가한 것뿐.
- 시안의 숫자 규칙: 돌 하나 = 12분(`MIN_PER_STONE`), 과목마다 하루 0~8돌(`PER_SUBJECT_MAX = 8`), 쌤 기준 = 시험 14일 전까지 1회독(늦으면 경고), 2회독 = 전체 돌 30%, 3회독 = 20%, 직전 1주 = 시험 6일 전~전날, 대결 점수 = 공부 분 + 맞힌 문제 × 2.
- 화면 문구는 해요체(캐릭터 말풍선은 그 캐릭터 말투). 폰 390px에서 가로 스크롤 없음, 누르는 곳 44px 이상.
- 새 SQL은 `web/supabase/migrations/0025_assistant_changes.sql`. 실행 전에도 앱은 정상(그 칸만 숨김).
- 보이는 기능마다 `web/src/lib/whatsNew.ts`에 시연 묶음. 자동 공지(`announce: true`)는 사용자가 띄우라고 할 때만.
- 끝날 때마다: `npx tsc --noEmit -p .` · `npx eslint <바꾼 파일>` · `npx vitest run` 전부 통과, 갤러리(`/dev/screens?s=…`) 390×844 캡처로 확인, commit 끝에 Co-Authored-By·Claude-Session 줄, `git push origin HEAD:main`.

## Review Focus

- 어제 테스터들이 저장한 옛 분량 형식 `{perDay, weights}` → 과목별 형식으로 바뀌어 읽혀야 함 (Task 1 테스트).
- 어떤 과목을 0돌로 두면 그 과목 1회독이 안 끝남 → "쉬는 중" 표시, 전체 끝 날짜 대신 안내 문구, NaN·Infinity 없음 (Task 1·2 테스트).
- 시험을 등록 안 한 사람 → 시험까지 띠 숨김, 1회독 끝 날짜만 (Task 1 테스트: `bandSegments`가 빈 배열).
- SQL 0025 전 → AI 바꾼 것 카드는 보이되 되돌리기·"오늘 바꾼 것" 띠는 숨김, 오류 없음 (Task 5 테스트).
- 사진 분류 AI가 실패(한도·느림) → "AI가 보기엔" 줄만 빠지고 고르기 버튼 4개는 그대로 (Task 5 테스트).

---

### Task 0: 깨진 테스트 3개를 지금 동작에 맞추기

**Files:**
- Modify: `web/tests/unit/prefs.test.ts` (기대값에 `hidden: []`, `plan: undefined`)
- Modify: `web/tests/unit/gemini-ladder.test.ts` ("does not walk the ladder on a timeout or broken answer" → 이름과 기대를 "walks to the next model on a broken answer, at most 3 tries"로)

- [ ] **Step 1:** prefs 테스트의 세 기대 객체에 `hidden: []`를 넣고(`plan`은 undefined라 toEqual이 무시), DEFAULT_PREFS 기대에도 `hidden: []`.
- [ ] **Step 2:** gemini-ladder 테스트: 첫 모델이 깨진 답(빈 text) → 두 번째 모델 호출 확인, 세 번 연속 실패면 `{ ok:false, reason:"failed" }`이고 fetch 호출 수 3.
- [ ] **Step 3:** Run `cd web && npx vitest run` → Expected: 333 passed, 0 failed.
- [ ] **Step 4:** Commit `test: prefs 모양·AI 모델 넘어가기 테스트를 지금 동작에 맞춤`.

### Task 1: 과목별 분량 계산 (보관해 둔 작업 살리기 + 띠 계산)

**Files:**
- Restore: `git stash pop` (stash "wip: 과목별 분량 시트·위 막대") — 충돌 나면 `teacher.ts`는 오늘 넣은 `thinking: "low"`를 유지하고 stash의 plan 액션을 합친다.
- Modify: `web/src/lib/plan.ts`
- Create: `web/tests/unit/plan.test.ts`

**Interfaces (Produces):**
- 이미 stash에 있음: `PlanPrefs = { per: Partial<Record<PackSubject, number>> }`, `DEFAULT_PLAN`, `PER_SUBJECT_MAX = 8`, `perDayOf(p)`, `parsePlan(raw)`(새·옛 형식), `pickToday(q, plan)`, `subjectEnd(remaining, perDay, today): string | null`.
- 새로: `bandSegments(phases: Phase[], today: string, exam: string | null): { name: string; pct: number }[]` (시험까지 일수 대비 %, 소수 1자리), `markerPct(day: string, today: string, exam: string): number` (그날 끝 위치 %), `needPerDay(remaining: number, today: string, exam: string): number` (쌤 기준일까지 끝내는 하루 돌 수), `todayStats(keys: string[], isDone: (packId: string, k: number) => boolean): { done: number; total: number; pct: number }`.

- [ ] **Step 1: 테스트 쓰기** (`plan.test.ts`, today = "2026-10-21", exam = "2026-12-14"):
  - `parsePlan({ perDay: 9, weights: {} })` → 네 과목 각 2 (`Math.round(9/4)`), `parsePlan({ per: { english: 12 } })` → english 8 (최대 8로).
  - `pickToday` — 영어 큐 [e0,e1,e2], 한국사 [k0..k5], plan {english:2, korean_history:3} → [e0,k0,e1,k1,k2] (과목을 번갈아).
  - `subjectEnd(54, 3, today)` = "2026-11-07", `subjectEnd(110, 4, today)` = "2026-11-17", `subjectEnd(0, 3, today)` = today, `subjectEnd(10, 0, today)` = null.
  - `forecast(174, 174, 9, today, exam)`: 2회독 11-18~11-23, 3회독 11-24~11-27, 실전 모의 11-28~12-07, 직전 1주 12-08~12-13.
  - `bandSegments(위 phases, today, exam)` pct = [51.9, 11.1, 7.4, 18.5, 11.1], `bandSegments(…, null)` = [].
  - `markerPct("2026-11-07", today, exam)` = 33.3, `needPerDay(110, today, exam)` = 3.
  - `todayStats(["a#0","a#1","b#0","b#1","c#0","c#1"], 앞 3개 끝)` = { done:3, total:6, pct:50 }, 빈 목록 = { done:0, total:0, pct:0 }.
- [ ] **Step 2:** Run `npx vitest run tests/unit/plan.test.ts` → 새 함수 없음으로 FAIL.
- [ ] **Step 3:** 네 함수를 `plan.ts`에 구현 (forecast·addDays·between 재사용).
- [ ] **Step 4:** Run → PASS. `npx tsc --noEmit -p .` 통과.
- [ ] **Step 5:** Commit `feat: 과목별 하루 분량 계산 + 시험까지 띠 계산`.

### Task 2: 분량 시트 = 시안 B (+ 늦을 때 경고, 저장할 때)

**Files:**
- Modify: `web/src/app/(app)/DailyPlan.tsx` (`PlanSheet`), `web/src/app/(app)/plan.module.css`
- Create: `web/tests/unit/PlanSheet.test.tsx`

**Interfaces:** Consumes Task 1. `PlanSheet` props에 `today?: string`(테스트용, 없으면 `studyDate(new Date())`).

- [ ] **Step 1: 테스트** (팩: 영어 54돌·한국사 110돌·과학 10돌 남음, 사회 팩 없음, exam 12-14):
  - 과목 줄마다 `role="slider"`(input range 0~8, aria-label "영어 하루 돌 수")와 "3돌" 표시, 사회 줄은 "준비 중".
  - plan {english:3, korean_history:4, science:2} → "하루 총 9돌 · 약 1시간 48분", "전체 1회독 끝 11/17".
  - 한국사 슬라이더를 2로 바꾸면 경고 "한국사가 늦어요 (12/14 끝)" + 버튼 "3돌로 맞추기", 누르면 한국사 3돌·경고 사라짐.
  - 과학을 0으로 → 과학 줄 "쉬는 중", 합계 줄 "쉬는 과목이 있어서 1회독이 안 끝나요".
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** 시안 B대로 구현: 위 "시험까지 계획" 띠(색: 1회독 #1cb0f6 · 2회독 #58cc02 · 3회독 #ce82ff · 실전 모의 #ff9600 · 직전 #ff4b4b, 과목별 끝 표시, 오늘·1회독 끝·시험 날짜, 범례), 과목 줄(이름 · 막대기 · n돌), 안내 한 줄, 합계, "이대로 할게요". 늦으면 띠의 쌤 기준일 뒤를 빨강 + 한 줄 경고(가장 늦은 과목) + 버튼 하나. 저장할 때 화면(STEPS)은 그대로.
- [ ] **Step 4:** Run → PASS. 갤러리 `plan-sheet`(정상), `plan-sheet-late`(경고) 추가해 390×844 캡처.
- [ ] **Step 5:** Commit `feat: 분량 시트를 시안 B로 (시험까지 띠·과목 막대기·늦을 때 경고)`.

### Task 3: 홈 = 시안 D

**Files:**
- Modify: `web/src/app/(app)/PackPath.tsx`, `web/src/app/(app)/homePath.module.css`, `web/src/app/(app)/DailyPlan.tsx` (`TodayStrip` → `TodayRow`)

**Interfaces:** Consumes `todayStats`, `OPEN_PLAN`. Produces `TodayRow({ packs, isDone, ready, plan, examDate })`.

- [ ] **Step 1:** 위 고정 상자(두 줄, 스크롤해도 위): 1줄 = 과목 버튼(원래 있던 과목 진도 k/N을 버튼 안에 작게) · "분량" 버튼(OPEN_PLAN) · 빈칸 · 친구 · 타이머 · 설정. 2줄 = `TodayRow`: "오늘 3/6 · 50%" + 진행 막대 + "열기 ›" → `/plan`; 분량 안 정했으면 "매일 커리큘럼 시작하기 · 하루 분량만 정하면 돼요 ›"(시트 열기).
- [ ] **Step 2:** 갤러리 `home-packs` 캡처: 두 줄이 위에 붙어 있고 390px에서 안 넘침. 스크롤 내려도 두 줄이 보이는지 캡처 한 장 더.
- [ ] **Step 3:** tsc·eslint·vitest. Commit `feat: 홈을 시안 D로 (위 고정 막대 + 오늘 % 줄)`.

### Task 4: 오늘 할 일 = 시안 A (+ 다 끝냈을 때)

**Files:**
- Modify: `web/src/app/(app)/DailyPlan.tsx` (`TodayPlan`), `web/src/app/(app)/plan.module.css`, `web/src/app/(app)/plan/PlanScreen.tsx`
- Create: `web/src/app/(app)/study/[id]/Essence.tsx` (PackSession의 `Essence`를 옮겨 export, PackSession은 import)
- Modify: `web/src/app/api/timer/route.ts`, `web/src/lib/server/duels.ts` (GET에 오늘 `answers`, `correct` 추가: pack_activity kind='answer')

**Interfaces:** Consumes `todayStats`, `forecast`, `Essence({ id })`. GET /api/timer → `{ ok, live, minutes, answers, correct }`.

- [ ] **Step 1:** 시안 A: 머리(뒤로 · 오늘 할 일 · 분량 바꾸기) → 큰 % 원 + "6돌 중 3돌 끝" + "약 36분 남았어요" + "1회독 끝 11/18 예상 · 시험 D-54" → 먼저 5분 기억 지키기 → 오늘 할 돌 체크 목록(끝 = 과목색 원 + 줄 긋기, 다음 돌 = 테두리 + "지금 하기") → 내일 꺼(점선) → ⭐ 보너스(할당량 제외 표시) → "다 끝내면 열려요 (6/6)" 잠긴 두 버튼 → AI 안내 한 줄 → 내 돌다리·AI에게 부탁하기.
- [ ] **Step 2:** 다 끝냈을 때: 초록 100% 카드("오늘 할당량 100%!" · n돌 · 오늘 공부 n분 · 정답률 n%) → 기억 지키기·오늘 돌 접힌 줄 → "이제 뭐 할까요?" → 오늘 꺼 복습·액기스(초록, 큰 버튼) → 내일 꺼 미리 하기("다음: … 외 n돌") → ✨ AI 액기스 카드(`Essence`, 누르면 불러옴).
- [ ] **Step 3:** 갤러리 `plan-screen`(진행 중)·`plan-screen-done`(다 끝냄) 캡처.
- [ ] **Step 4:** tsc·eslint·vitest. Commit `feat: 오늘 할 일을 시안 A로 (큰 % 원·체크 목록·다 끝냈을 때)`.

### Task 5: AI 탭 = 지금 모습 + 바꾼 것 카드 + 되돌리기 + 사진 보낼 때

**Files:**
- Create: `web/supabase/migrations/0025_assistant_changes.sql` (assistant_changes: id, user_id default auth.uid(), label, href, kind, undo jsonb, undone bool, created_at; RLS 본인 + is_approved)
- Create: `web/src/lib/server/changes.ts`, `web/src/app/api/teacher/changes/route.ts` (GET 오늘 목록), `web/src/app/api/teacher/undo/route.ts` (POST {id}), `web/src/app/api/teacher/classify/route.ts` (POST {image} → {ok, subject, packId, what})
- Modify: `web/src/lib/server/teacher.ts` (Done에 kind·id), `web/src/app/api/teacher/job/route.ts` (기록), `web/src/app/(app)/teacher/TeacherChat.tsx`, `teacher.module.css`
- Create: `web/tests/unit/changes.test.ts`

**Interfaces (Produces):**
- `type ChangeKind = "add" | "redo" | "done" | "hide" | "show" | "plan" | "note"`
- `type Undo = { type: "deleteProject"; id: string } | { type: "progress"; packId: string; data: unknown } | { type: "hidden"; hidden: string[] } | { type: "deleteNotes"; ids: string[] } | { type: "plan"; plan: PlanPrefs | null }`
- `recordChange(me, c: { label: string; href?: string; kind: ChangeKind; undo?: Undo }): Promise<number | null>` (표 없으면 null)
- `listChanges(me, day: string): Promise<Change[] | null>`, `applyUndo(me, id: number): Promise<"ok" | "gone" | "failed">`
- `Done = { label; href?; kind?: ChangeKind; id?: number }`

- [ ] **Step 1: 테스트** (`changes.test.ts`, 가짜 supabase): 표 없음(42P01) → `recordChange` null·`listChanges` null; `applyUndo` — deleteProject면 projects delete 호출 후 undone=true; progress면 pack_progress에 이전 data upsert; 이미 undone이면 "gone".
- [ ] **Step 2:** Run → FAIL. **Step 3:** 구현. teacherTurn의 액션마다 되돌리기 정보: mix/cram → deleteProject, mark → 바꾸기 전 진도, hide → 바꾸기 전 hidden, note/make → 넣은 note id들, plan → 바꾸기 전 plan. delete는 되돌리기 없음.
- [ ] **Step 4:** TeacherChat: 말풍선·마스코트·인사는 그대로. AI 답 아래 링크를 "바꾼 것 카드"로(종류 표시 + / ↺ / ✓ / − / =, 열기·풀기, 되돌리기 버튼 → POST undo → 카드에 "되돌렸어요"). 헤더 아래 "오늘 AI가 바꾼 것 n개 · 모두 보기"(0이거나 표 없으면 숨김, 누르면 목록 시트 + 되돌리기). 입력창 위 자주 하는 요청 칩 한 줄(오늘 뭐부터? · 어려운 문제 많이 · 벼락치기 · 분량 바꾸기).
- [ ] **Step 5:** 사진 보낼 때: 파일 고르면 원래의 과목·종류 칩 대신 패널 — 썸네일 · "AI가 보기엔: …"(classify, 실패하면 줄 숨김) · "이 사진으로 뭐 할까요?" 4버튼(그 단원에 넣기(추천) · 이 문제 풀어 줘 · 벼락치기로 외우기 · 다른 단원에 넣기 → 단원 목록) · 문제 들어갈 곳 칩(이해 확인 · 실전 2 · 실전 3 · 심화). 고르면 올리기 → job(note/cram) 또는 teacherTurn("이 문제 풀어 줘")으로. 테스트: classify가 `{ok:false}`여도 버튼 4개 렌더.
- [ ] **Step 6:** 갤러리 `teacher`(카드·띠)·`teacher-photo` 캡처. tsc·eslint·vitest. Commit `feat: AI 탭에 바꾼 것 카드·되돌리기·사진 보낼 때 (SQL 0025)`.

### Task 6: 업데이트 창 = 시안 B

**Files:**
- Modify: `web/src/components/WhatsNew.tsx`, `WhatsNew.module.css`, `web/src/lib/whatsNew.ts`
- Create: `web/tests/unit/WhatsNew.test.tsx`

- [ ] **Step 1: 테스트:** OPEN_EVENT로 열면 목차 칩 9개, 칩 3번 누르면 3번 제목, "다음 (n/9)" 숫자, "건너뛰기" 누르면 닫히고 SEEN_KEY 저장.
- [ ] **Step 2:** Run → FAIL. **Step 3:** 구현: 위 칩 줄(현재 칩 강조, 눌러서 점프) · 시연 · 제목 · 설명 · 이전 / 다음(n/9) · 건너뛰기. 새 묶음 id "2026-10-21", 항목 9개(매일 커리큘럼·분량 / 오늘 할 일 % / 기억 지키기·오늘 복습 / AI가 직접 바꿔요·되돌리기 / 사진 → 단원 / 벼락치기 / 오답 노트·미니 채팅 / 친구 대결·리그·타이머 / D-7 직전 모드), 시연은 새 화면 모양으로. `announce: false` (사용자가 띄우라 하면 true).
- [ ] **Step 4:** Run → PASS. 갤러리 `whats-new` 캡처. Commit `feat: 업데이트 창을 시안 B로 (목차 칩·넘기기)`.

### Task 7: 친구 = 시안 A + B, 대결 문구 계산

**Files:**
- Modify: `web/src/app/(app)/friends/FriendsScreen.tsx`, `friends.module.css`, `web/src/lib/friends.ts`
- Create: `web/tests/unit/friends.test.ts`

**Interfaces:** Produces `catchUpStones(gap: number): number` = `Math.ceil(gap / 28)` (돌 하나 ≈ 12분 + 맞힌 문제 8개 × 2 = 28점).

- [ ] **Step 1: 테스트:** `catchUpStones(120)` = 5, `catchUpStones(1)` = 1, `catchUpStones(0)` = 0.
- [ ] **Step 2:** Run → FAIL → 구현 → PASS.
- [ ] **Step 3:** 화면: 위 "지금 공부 중" 얼굴 줄(이니셜 원 + 주황 테두리 + 과목·분, "나도 켜기") · 퀘스트 막대 · 탭(오늘 / 대결 / 리그, 받은 신청 빨간 점). 오늘 탭 = 원래 목록 그대로. 대결 탭 = 받은 신청 카드 → 큰 VS 카드(나 vs 상대, 점수, 막대, "120점 뒤 · 돌 5개쯤이면 따라잡아요" / "앞서는 중" / "동점") → 신청 목록 → 지난 대결. 리그 탭 = 티어 띠 → 순위(승급선 줄 "여기까지 월요일에 승급", 6명 이상이면 강등선).
- [ ] **Step 4:** 갤러리 `friends-duel`·`friends-league` 캡처. tsc·eslint·vitest. Commit `feat: 친구 화면을 시안 A+B로, 대결 따라잡기 계산`.

### Task 8: 마무리

- [ ] **Step 1:** 전체 `npx tsc --noEmit -p .`, `npx eslint src`, `npx vitest run` 통과.
- [ ] **Step 2:** `docs/HANDOFF.md` 3·4장, `docs/feature-tree.md`, `docs/meeting-2026-10-21.md`(구현 완료 표시) 갱신.
- [ ] **Step 3:** Commit `docs: 10-21 시안 구현 반영` → `git push origin HEAD:main` → SQL 0025를 클립보드로(PowerShell `Get-Content -Raw -Encoding UTF8 … | Set-Clipboard`).
- [ ] **Step 4:** 사용자에게: 바뀐 화면 목록 + "업데이트 공지 띄울까요?"(띄우라 하면 `announce: true`로 한 줄 바꿔 배포).
