# M1: 처음부터 로그인까지 + 호스팅 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 빈 폴더에서 시작해 "경성을 명문고로" 웹앱의 로딩 → 구글 로그인 → 학교·학년 입력 → 승인 대기까지 동작하는 앱을 만들고, Vercel에 테스트 주소·진짜 주소로 올린다.

**Architecture:** Next.js(App Router, TypeScript) PWA를 `web/`에 둔다. 로그인·DB는 Supabase(`@supabase/ssr`로 쿠키 세션, 미들웨어에서 세션 갱신). 화면 이동 규칙은 순수 함수 `routeFor()` 하나에 모아 테스트한다. 스타일은 CSS 변수 토큰 + CSS Modules(시안 v4 값 그대로).

**Tech Stack:** Next.js (create-next-app 최신), React, TypeScript, @supabase/supabase-js, @supabase/ssr, pretendard(npm), Vitest + @testing-library/react + jsdom, Playwright.

**Spec:** `docs/2026-10-17-spec-v1.md` (12장 화면 0·14·15·22, 13장 처음 설정 순서, 12장 디자인 토큰·마감 규칙, 16장 기술). 시안: `.superpowers/brainstorm/1676-1792218694/content/screens-v4.html` ⓪ 로딩 · ⑨ 로그인.

**전체 로드맵 (이 계획은 M1만):** M1 로그인·호스팅 → M2 앱 뼈대(탭·전환·소리·5가지 상태) → M3 처음 설정(개인정보·AI 키·일과·시험·자료 올리기)+Gemini 처리 → M4 돌다리 엔진·문제 유형·채점 → M5 카드·간격 반복 → M6 AI 선생님 → M7 알림·예약 작업 → M8 친구·그룹·관리자 → M9 설정 전체 → M10 실기기 확인·마감. 각 M은 별도 계획.

## Global Constraints

- 앱 이름: `경성을 명문고로` (manifest `name`·`short_name` 둘 다)
- 색: 메인 `#1CB0F6`, 눌림 `#1899D6`, 연한 파랑 `#DDF4FF`, 정답 `#58CC02`(눌림 `#58A700`), 오답 `#FF4B4B`(눌림 `#EA2B2B`), 진한 글자 `#3C3C3C`, 본문 `#4B4B4B`, 흐림 `#AFAFAF`, 테두리 `#E5E5E5`, 공부 칸 `#F2F4F6`, 바탕 `#FFFFFF`
- 모서리: 버튼 12px, 카드 16px. 통통한 버튼 = 아래 4px 진한 그림자, 누르면 4px 내려감
- 글꼴: Pretendard 하나(제목 800, 본문 500). 본문 최소 16px. 간격은 4·8·12·16·24·32만
- 다크 모드 없음. 이모지 없음. 마스코트 없음
- 화면 문구는 해요체. 오류 문구는 사과하지 않고 다음 행동을 말함
- 애니메이션은 반응에만, `prefers-reduced-motion`이면 움직임 제거
- PWA: `display: standalone`, 당겨서 새로고침 끔(`overscroll-behavior: none`), 화면 확대 끔, 안전 영역(`viewport-fit=cover`)
- 한국어 줄바꿈: 제목·버튼에 `word-break: keep-all`
- 검사 크기: 아이폰 390×844, 아이패드 820×1180. 가로 스크롤 생기면 실패
- 비밀값(키)은 `.env.local`·Vercel 환경변수에만. 저장소에 올리지 않음

## Review Focus

1. **로그인 취소·실패**: 구글 창에서 취소하거나 콜백에 `error`가 붙어 오면 빈 화면이 아니라 로그인 화면에 "로그인을 마치지 못했어요. 다시 시도해 주세요." + 다시 시도 버튼 → Task 4 테스트
2. **주소마다 돌아오는 곳**: localhost·테스트 주소·진짜 주소 어디서 로그인해도 같은 주소의 `/auth/callback`으로 돌아와야 함(다른 주소로 튀면 로그인 무한 반복) → Task 4 테스트(`redirectTo`가 현재 origin 기반)
3. **두 번 누르기**: 로그인·다음 버튼을 빠르게 두 번 눌러도 요청 한 번, 누른 뒤엔 비활성 → Task 4·6 테스트
4. **승인 전 직접 주소 입력**: 승인 대기 사용자가 `/` 를 직접 열어도 `/waiting`으로 감, DB도 RLS로 막힘 → Task 5 테스트 + Task 6 RLS 테스트 SQL
5. **아이폰 홈 화면 앱에서 구글 로그인**: 홈 화면에 추가된 상태에서 로그인하면 사파리로 튀어나가 세션이 앱에 안 돌아오는 경우가 알려져 있음 → 자동 테스트 불가. Task 8 실기기 확인 목록 1번으로 고정, 실패 시 대책(같은 창 이동 유지, 안 되면 "사파리에서 로그인 후 홈 화면 앱 열기" 안내 화면)을 M2 첫 작업으로

---

## 파일 구조

```
naesin-study/
  .gitignore                 # node_modules, .next, .env*, .superpowers, .playwright-mcp, .taste-skill
  docs/                      # (기존)
  web/
    package.json
    next.config.ts
    vitest.config.ts
    vitest.setup.ts
    playwright.config.ts
    .env.example             # NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY
    middleware.ts            # 세션 갱신 + routeFor 적용
    supabase/migrations/0001_profiles.sql
    public/icons/            # icon-192.png, icon-512.png, apple-touch-icon.png
    src/
      app/
        layout.tsx           # 폰트·토큰·viewport·manifest 연결
        manifest.ts          # PWA manifest
        globals.css          # 리셋 + 토큰 import + PWA 동작
        page.tsx             # 홈 자리(승인된 사람만) — "준비 중이에요" 임시
        login/page.tsx       # 화면 14
        onboarding/school/page.tsx   # 화면 15의 첫 질문(학교·학년)
        waiting/page.tsx     # 화면 22
        auth/callback/route.ts
      styles/tokens.css
      components/Button.tsx, Button.module.css
      components/LoadingDots.tsx, LoadingDots.module.css
      lib/supabase/client.ts, server.ts, middleware.ts
      lib/routing.ts         # routeFor
      lib/auth.ts            # startGoogleLogin
      lib/profile.ts         # saveSchool, getProfileState
    tests/
      unit/*.test.ts(x)
      e2e/screens.spec.ts
```

---

### Task 1: 프로젝트 만들기 + 테스트 도구

**Files:**
- Create: `.gitignore`, `web/` (create-next-app), `web/vitest.config.ts`, `web/vitest.setup.ts`, `web/playwright.config.ts`, `web/tests/unit/smoke.test.ts`

**Interfaces:**
- Produces: `npm test`(Vitest), `npm run test:e2e`(Playwright), `npm run dev`, `npm run build` 스크립트

- [ ] **Step 1:** 루트에서 `git init`, `.gitignore` 작성(위 목록)
- [ ] **Step 2:** `npx create-next-app@latest web --ts --app --src-dir --eslint --no-tailwind --import-alias "@/*" --use-npm` 실행. Expected: `web/src/app/page.tsx` 생성
- [ ] **Step 3:** 개발 의존성 설치: `vitest @vitejs/plugin-react jsdom @testing-library/react @testing-library/jest-dom @testing-library/user-event @playwright/test`, 런타임: `@supabase/supabase-js @supabase/ssr pretendard`. `npx playwright install chromium webkit`
- [ ] **Step 4:** `vitest.config.ts`(environment jsdom, setupFiles `vitest.setup.ts`, alias `@`→`src`), `playwright.config.ts`(webServer `npm run dev`, projects: `iphone` 390×844 webkit, `ipad` 820×1180 webkit), package.json 스크립트 `test`, `test:e2e`
- [ ] **Step 5:** 도구 확인용 `tests/unit/smoke.test.ts`(`@/` 경로로 `src/app/layout.tsx`의 `metadata`를 import해서 존재 확인) → `npm test` PASS, `npm run build` 성공
- [ ] **Step 6: Commit** `git add -A && git commit -m "chore: scaffold Next.js app with Vitest and Playwright"`

### Task 2: 디자인 토큰 + 버튼 + 로딩 점

**Files:**
- Create: `web/src/styles/tokens.css`, `web/src/components/Button.tsx`, `Button.module.css`, `web/src/components/LoadingDots.tsx`, `LoadingDots.module.css`
- Modify: `web/src/app/globals.css`, `web/src/app/layout.tsx`
- Test: `web/tests/unit/Button.test.tsx`, `web/tests/unit/LoadingDots.test.tsx`

**Interfaces:**
- Produces:
  - CSS 변수: `--blue --blue-d --blue-bg --green --green-d --red --red-d --ink --text --mute --line --field --bg --r-btn(12px) --r-card(16px)` (값은 Global Constraints)
  - `Button({ variant: "primary" | "ghost" | "flat", busy?: boolean, ...buttonProps }): JSX.Element` — `busy`면 `disabled` + `aria-busy="true"`
  - `LoadingDots(): JSX.Element` — `role="status"`, `aria-label="불러오는 중"`, 점 3개

- [ ] **Step 1: 실패하는 테스트**
  - `Button.test.tsx`: `primary` 렌더 시 `button` 역할·글자 보임 / `busy` 이면 `toBeDisabled()`, `aria-busy="true"` / `onClick`은 `busy`일 때 호출 안 됨
  - `LoadingDots.test.tsx`: `getByRole("status", { name: "불러오는 중" })` 존재, 자식 점 3개
- [ ] **Step 2:** `npm test` → FAIL
- [ ] **Step 3: 구현.** primary = 파랑 바탕 흰 글자 + `box-shadow: 0 4px 0 var(--blue-d)`, `:active`에서 `translateY(4px)`+그림자 0. ghost = 흰 바탕, 2px `--line` 테두리, 아래 4px `--line` 그림자, 글자 파랑. flat = `--field` 바탕, 그림자 없음. 높이 52px, 폭 100%, 글자 16px/800, `word-break: keep-all`, focus-visible 3px `#84D8FF` 외곽선. 로딩 점 = 14px 파란 원 3개, 0.15초씩 늦게 12px 튀기기(시안 ⓪), reduced-motion이면 정지. `globals.css`: 토큰 import, `body{background:var(--bg);color:var(--text);font-family:"Pretendard Variable",Pretendard,system-ui,sans-serif;overscroll-behavior:none;-webkit-tap-highlight-color:transparent}`, `layout.tsx`에서 `pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css` import
- [ ] **Step 4:** `npm test` → PASS
- [ ] **Step 5: Commit** `feat: design tokens, Button, LoadingDots`

### Task 3: PWA 기본 (manifest·viewport·아이콘)

**Files:**
- Create: `web/src/app/manifest.ts`, `web/public/icons/icon-192.png`, `icon-512.png`, `apple-touch-icon.png`
- Modify: `web/src/app/layout.tsx`
- Test: `web/tests/unit/manifest.test.ts`

**Interfaces:**
- Produces: `/manifest.webmanifest`

- [ ] **Step 1: 실패하는 테스트** `manifest.test.ts`: `manifest()` 결과가 `name === "경성을 명문고로"`, `short_name === "경성을 명문고로"`, `display === "standalone"`, `start_url === "/"`, `background_color === "#FFFFFF"`, `theme_color === "#FFFFFF"`, `lang === "ko"`, 아이콘 192·512 포함
- [ ] **Step 2:** FAIL 확인
- [ ] **Step 3: 구현.** `layout.tsx`의 `metadata`: `title: "경성을 명문고로"`, `appleWebApp: { capable: true, title: "경성을 명문고로", statusBarStyle: "default" }`, `icons.apple: "/icons/apple-touch-icon.png"`. `viewport`: `width=device-width, initialScale 1, maximumScale 1, userScalable false, viewportFit "cover", themeColor "#FFFFFF"`. 아이콘 = 파랑 `#1CB0F6` 바탕에 흰 굵은 글자 "경" 하나(임시, M10에서 확정) — 스크립트 없이 이미지 편집 도구나 SVG→PNG 변환으로 3개 크기 생성
- [ ] **Step 4:** PASS 확인, `npm run build` 성공
- [ ] **Step 5: Commit** `feat: PWA manifest, viewport, icons`

### Task 4: Supabase 연결 + 로그인 화면

**Files:**
- Create: `web/src/lib/supabase/client.ts`, `server.ts`, `middleware.ts`, `web/src/lib/auth.ts`, `web/src/app/login/page.tsx`, `login.module.css`, `web/src/app/auth/callback/route.ts`, `web/.env.example`
- Test: `web/tests/unit/auth.test.ts`, `web/tests/unit/LoginPage.test.tsx`

**Interfaces:**
- Produces:
  - `createBrowserSupabase(): SupabaseClient` / `createServerSupabase(): Promise<SupabaseClient>` (`@supabase/ssr` 표준 쿠키 처리)
  - `startGoogleLogin(supabase: Pick<SupabaseClient,"auth">, origin: string): Promise<{ ok: true } | { ok: false }>` — `signInWithOAuth({ provider: "google", options: { redirectTo: \`${origin}/auth/callback\` } })`
  - `GET /auth/callback?code=…` → 코드 교환 성공 시 `/` 로, 실패나 `error` 파라미터면 `/login?error=1` 로 redirect
  - 로그인 화면 문구(시안 ⑨, 고정): 제목 `경성을` 줄바꿈 `명문고로`(h1, 34px/800, 자간 -0.03em), 부제 `AI가 오늘 할 공부를 정해줘요.`, 버튼(ghost, 구글 G 로고 SVG + `구글로 계속하기`), 오류 문구 `로그인을 마치지 못했어요. 다시 시도해 주세요.`

- [ ] **Step 1: 실패하는 테스트**
  - `auth.test.ts`: 가짜 `auth.signInWithOAuth`를 넘겨 `startGoogleLogin(fake, "https://test.vercel.app")` 호출 → 인자가 `{ provider: "google", options: { redirectTo: "https://test.vercel.app/auth/callback" } }` / 가짜가 `{ error: {...} }` 반환 시 `{ ok: false }`
  - `LoginPage.test.tsx`: 제목·부제·버튼 글자 정확히 보임 / 버튼 두 번 빠르게 클릭 → `signInWithOAuth` 1번만 호출, 클릭 후 버튼 비활성 / `searchParams.error="1"` 이면 오류 문구와 `다시 시도` 버튼 보임 / `startGoogleLogin`이 `{ok:false}`면 오류 문구 보이고 버튼 다시 활성
- [ ] **Step 2:** FAIL 확인
- [ ] **Step 3: 구현.** 화면 배치는 시안 ⑨: 흰 바탕, 제목 블록 세로 가운데, 버튼 화면 아래 고정(안전 영역 + 32px). 아이패드에서는 내용 폭 최대 420px 가운데. `origin`은 `window.location.origin`
- [ ] **Step 4:** PASS 확인
- [ ] **Step 5: Commit** `feat: Supabase auth and Google login screen`

### Task 5: 화면 이동 규칙 (`routeFor`) + 미들웨어

**Files:**
- Create: `web/src/lib/routing.ts`, `web/middleware.ts`
- Test: `web/tests/unit/routing.test.ts`

**Interfaces:**
- Produces:
  - `type ProfileState = { signedIn: false } | { signedIn: true; school: string | null; grade: 1 | 2 | 3 | null; status: "pending" | "approved" | "paused" }`
  - `routeFor(state: ProfileState, path: string): string | null` — 보내야 할 경로, 그대로 두면 `null`
  - 규칙: 로그인 안 함 → `/login`(단 `/login`, `/auth/callback`은 통과) / 학교나 학년 없음 → `/onboarding/school` / `pending` → `/waiting` / `paused` → `/waiting` / `approved`가 `/login`·`/onboarding/school`·`/waiting`에 있으면 `/` / 그 외 `null`

- [ ] **Step 1: 실패하는 테스트** `routing.test.ts` — 표 형태 테스트로 위 규칙 전부 + Review Focus 4: `{signedIn:true, school:"경성고", grade:2, status:"pending"}` 에서 `routeFor(s, "/") === "/waiting"`, `routeFor(s, "/anything") === "/waiting"` / 로그인 안 한 상태에서 `/auth/callback`은 `null`
- [ ] **Step 2:** FAIL 확인
- [ ] **Step 3: 구현.** `middleware.ts`: Supabase 세션 갱신 → 로그인했으면 `profiles`에서 `school, grade, status` 한 번 조회 → `routeFor` 결과가 있으면 redirect. matcher는 `_next`, `icons`, `manifest.webmanifest`, 정적 파일 제외
- [ ] **Step 4:** PASS 확인
- [ ] **Step 5: Commit** `feat: routing rules and middleware`

### Task 6: 프로필 표 + 학교·학년 화면 + 승인 대기 화면

**Files:**
- Create: `web/supabase/migrations/0001_profiles.sql`, `web/supabase/tests/0001_profiles_rls.sql`, `web/src/lib/profile.ts`, `web/src/app/onboarding/school/page.tsx`(+css), `web/src/app/waiting/page.tsx`(+css), `web/src/app/page.tsx`
- Test: `web/tests/unit/profile.test.ts`, `web/tests/unit/SchoolPage.test.tsx`, `web/tests/unit/WaitingPage.test.tsx`

**Interfaces:**
- Consumes: `createBrowserSupabase`, `Button`, `LoadingDots`
- Produces:
  - 표 `public.profiles(id uuid pk references auth.users on delete cascade, name text, school text, grade smallint check (grade in (1,2,3)), status text not null default 'pending' check (status in ('pending','approved','paused')), is_admin boolean not null default false, created_at timestamptz default now())`
  - 새 가입자 → 트리거로 `profiles` 행 자동 생성(name = 구글 이름)
  - RLS: 본인 행만 select / 본인은 `school, grade`만 update 가능(`status`, `is_admin`은 못 바꿈 — 컬럼 권한으로 강제)
  - `saveSchool(supabase, { school: string, grade: 1|2|3 }): Promise<{ ok: boolean }>` — 학교 이름 앞뒤 공백 제거, 빈 문자열이면 저장 안 하고 `{ok:false}`
  - 학교·학년 화면 문구: 제목 `어느 학교`↵`몇 학년이에요?`, 학교 입력칸(기본값 `경성고`), 학년 세 칸 `1학년` `2학년` `3학년`(토스형 회색 칸, 고르면 연한 파랑), 버튼 `다음`(학교·학년 다 채워야 활성)
  - 승인 대기 문구: 제목 `관리자가`↵`확인 중이에요`, 본문 `승인되면 바로 시작할 수 있어요.`, 아래 글자 링크 `로그아웃`. 창이 다시 보일 때(`visibilitychange`) 상태 재조회 → 승인됐으면 `/`로
  - 홈 자리(`/`): `준비 중이에요` 한 줄(M2에서 교체)

- [ ] **Step 1: 실패하는 테스트**
  - `profile.test.ts`: `saveSchool(fake, {school:"  경성고 ", grade:2})` → update 인자 `{ school: "경성고", grade: 2 }` / `school:"   "` → `{ok:false}`, update 호출 안 됨
  - `SchoolPage.test.tsx`: 학년 안 고르면 `다음` 비활성 / 고르면 활성 / 두 번 클릭해도 `saveSchool` 1번
  - `WaitingPage.test.tsx`: 문구 정확 / `visibilitychange` 후 상태가 `approved`면 `/`로 이동 호출
  - `supabase/tests/0001_profiles_rls.sql`: 사용자 A로 B의 행 select → 0행 / A가 자기 `status`를 `approved`로 update → 권한 오류 / A가 자기 `school` update → 성공 (Supabase SQL 편집기나 `supabase test db`로 실행, 결과를 커밋 메시지에 기록)
- [ ] **Step 2:** FAIL 확인
- [ ] **Step 3: 구현** (화면 배치는 시안 ⑩ 처음 설정 스타일: 위 뒤로가기 없음, 큰 질문, 아래 고정 버튼)
- [ ] **Step 4:** 단위 테스트 PASS, RLS SQL을 사용자 Supabase 프로젝트에서 실행해 3개 기대 결과 확인
- [ ] **Step 5: Commit** `feat: profiles table, school step, waiting screen`

### Task 7: 화면 크기 검사 (마감 게이트)

**Files:**
- Create: `web/tests/e2e/screens.spec.ts`

**Interfaces:**
- Consumes: 모든 화면 경로. 로그인 필요한 화면은 `?preview=1` 같은 우회 없이, Playwright에서 Supabase 세션 없이 볼 수 있는 `/login`, `/login?error=1` 만 검사(나머지는 M2에서 테스트 계정으로)

- [ ] **Step 1: 테스트 작성** — `iphone`·`ipad` 두 프로젝트에서 `/login`, `/login?error=1` 열기 → `document.documentElement.scrollWidth <= window.innerWidth` / h1이 정확히 2줄(`경성을`·`명문고로`) / 버튼이 화면 안에 완전히 보임 / 스크린샷 `tests/e2e/__screens__/{project}-{name}.png` 저장
- [ ] **Step 2:** `npm run test:e2e` PASS, 스크린샷 4장을 시안 ⑨와 나란히 놓고 직접 비교(글자 크기·여백·버튼 위치). 다르면 고치고 다시
- [ ] **Step 3: Commit** `test: screen-size checks for login`

### Task 8: 호스팅 (사용자와 함께)

사용자 계정이 필요한 단계는 사용자가 하고, 나머지는 Claude가 한다. 사용자가 할 명령은 프롬프트에 `! 명령`으로 치게 안내.

- [ ] **Step 1 (사용자):** supabase.com 가입 → 새 프로젝트(지역: Northeast Asia (Seoul)) → Project URL·anon key를 Claude에게 전달 → Claude가 `web/.env.local` 작성(커밋 안 함)
- [ ] **Step 2 (Claude):** `0001_profiles.sql`을 SQL 편집기에 붙여넣을 수 있게 제공 → 사용자가 실행 → Task 6 RLS 검사 실행
- [ ] **Step 3 (사용자, 안내 화면 단위로):** Google Cloud Console → OAuth 동의 화면(외부, 테스트 사용자에 5명 이메일) → OAuth 클라이언트(웹) 생성, 승인된 리디렉션 URI = `https://<프로젝트>.supabase.co/auth/v1/callback` → 클라이언트 ID·비밀을 Supabase Authentication › Providers › Google에 입력
- [ ] **Step 4 (사용자):** GitHub에 비공개 저장소 `naesin-study` 생성 → Claude가 `git remote add origin …` 후 push (사용자 인증은 `! git push`로)
- [ ] **Step 5 (사용자):** `! npx vercel login` → Claude가 `npx vercel link`(Root Directory = `web`) → 환경변수 2개를 Production·Preview 둘 다에 등록
- [ ] **Step 6 (Claude):** `npx vercel` = 테스트 주소, `npx vercel --prod` = 진짜 주소. 두 주소를 Supabase Authentication › URL Configuration의 Site URL(진짜 주소)과 Redirect URLs(`https://*.vercel.app/auth/callback`, `http://localhost:3000/auth/callback`)에 등록
- [ ] **Step 7 (함께):** 진짜 주소에서 컴퓨터로 로그인 → 학교 입력 → 대기 화면 확인 → Supabase 표에서 내 `status`를 `approved`, `is_admin`을 `true`로 바꿈 → 대기 화면이 `/`로 넘어가는지 확인
- [ ] **Step 8 (사용자, 실기기 확인 목록):** ① 아이폰 사파리 → 공유 → 홈 화면에 추가 → 앱에서 구글 로그인 후 **앱 안으로 돌아오는지**(Review Focus 5) ② 주소창 없이 전체 화면인지 ③ 당겨서 새로고침 안 되는지 ④ 아이패드에서 같은 계정으로 들어가 같은 상태인지. 결과를 `docs/qa/m1-device-check.md`에 기록
- [ ] **Step 9: Commit** `chore: deployment config and M1 device check notes`
