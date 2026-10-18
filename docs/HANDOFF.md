# 인수인계 (자동 압축 대비) — 2026-10-18 오후

## 지금 상태
| 브랜치 | 내용 | 상태 |
|---|---|---|
| `main` | M1 로그인·승인, M2 앱 뼈대, M3a 처음 설정(개인정보·AI 키·일과·시험) | 배포됨 https://naesin-study.vercel.app |
| `m3b-materials` | 자료 올리기·AI 읽기(PDF 10쪽 조각)·그룹 공유·자료함 | 리뷰 수정 완료. **사용자가 0006 SQL + 검사 실행 후 main 병합** |
| `m4a-path` (m3b 위) | 문제 은행·이중 검사·규칙 플래너·오늘 계획 API | 서버 완료. **다음: 화면** |

DB: 0001~0005 실행됨. 0006, 0007 미실행 (각 `web/supabase/tests/000N_*_rls.sql` 검사 스크립트 있음, 클립보드 복사 → SQL Editor → Run → 전부 PASS 확인).
Vercel: `AI_KEY_SECRET` Production 설정됨 (Preview 미확인).

## M4a 남은 일 (계획: docs/superpowers/plans/2026-10-18-m4a-path.md)
1. `/today` 인트로: "돌아오셨군요!" + 오늘은 N분 + 돌 목록(조건 2 미리보기, `GET /api/today/preview`) + "올린 자료로 만든 오늘 계획이에요"(플래너는 AI 아님 — 정직하게) → 시작하기
2. `/today/condition` 레버: 얼굴 빨강→초록, 5칸(CONDITION_NAMES/CONDITION_MINUTES), 끌수록 돌 목록이 늘어남, "이걸로 할게요" → `POST /api/today {condition}` → 홈
3. 홈: 계획 있으면 듀오링고 길(과목 색 배너, 완료 ✓·지금 링+"시작"·잠김), 지금 돌 → `/lesson/[id]`(M4b 자리: "문제 화면은 다음 업데이트에서 열려요"). 계획 없고 문제 있으면 "오늘 계획 짜기" 카드 → `/today`(자동 이동은 안 함: 뒤로가기 함정). 문제 없고 개념 있으면 "AI가 문제를 만들어요" → `/prepare`
4. `/prepare`: 열려 있는 동안 `POST /api/questions/generate` 반복, "개념 N개 남음", 끝나면 "오늘 계획 짜기"
5. 갤러리·e2e → 새 검사 AI 리뷰(opus) → 수정
6. 그다음 M4b: 문제 화면(OX·객관식·빈칸 타일·서술형 AI 채점·본문암기 5단계), 정답/오답 판+소리, 완료 화면, 숨은 타이머, concept_progress 갱신, setStudying(true)

## 작업 규칙
- 매 Task: 테스트 먼저 → 구현 → `npx vitest run` → 필요 시 `npx next typegen`(두 번) → `npx tsc --noEmit` → `npm run build` → e2e → 커밋(Co-Authored-By + Claude-Session 줄)
- SQL은 Edit 도구로 편집(JS `String.replace`는 `$$`를 망가뜨림 — 함수 replacer 사용)
- 진행 기록: `.superpowers/sdd/<plan>/progress.md`에 Ruling/Final 줄
- 병합 순서: 0006 실행 → m3b → main / 0007 실행 → m4a → main
