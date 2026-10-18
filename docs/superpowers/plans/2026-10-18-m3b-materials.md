# M3b: 자료 올리기 · AI가 읽기 · 그룹 공유 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Checkbox steps.

**Goal:** 승인된 사람이 교과서 PDF·필기 사진·기출·범위표를 올리면, AI가 시험 범위 쪽만 읽어 개념(근거 쪽 포함)을 뽑고, 기출이면 출제 경향을 숫자로 보여준다. 교과서·기출·범위표는 같은 학교·학년 그룹이 같이 쓰고, 필기는 나만 본다. 흐린 사진은 그 장만 다시 찍게 한다. 필기를 올리면 AI가 "오늘 어려웠던 거 있어요?" 한 번 묻고 답을 저장한다(4단계 길 만들기 재료).

**Architecture:**
- 파일은 **브라우저 → Supabase Storage**로 바로 올린다(Vercel 함수 요청 한도 ~4.5MB 회피). 사진은 올리기 전에 기기에서 줄임(긴 변 1600px JPEG 0.8).
- 읽기는 **조각 단위 API** `POST /api/materials/:id/read` — 한 번 부를 때 사진 최대 4장 또는 PDF 10쪽만 처리하고 진행률을 돌려준다. 화면이 열려 있는 동안 브라우저가 반복 호출. 앱을 나가면 멈췄다가 다음에 자료함/홈을 열 때 이어서 함. (완전한 뒤에서 처리 + 끝나면 알림은 M7 예약 작업에서) `[Ruling]`
- PDF는 Gemini Files API에 한 번 올려 `file_uri`(48시간 유효)를 자료 행에 저장하고, 조각마다 "N~M쪽만" 읽게 한다. 만료되면 다시 올림.
- 그룹: `groups(school, grade)`. 보안 정의 함수 `my_group()`이 승인된 사람의 그룹을 찾거나 만든다. 공유 자료는 `group_id`, 개인 자료는 `group_id is null`.
- Gemini 호출은 기존 `src/lib/server/gemini.ts`를 확장(`inline_data`·`file_data` 부분 지원, 업로드 함수).

**Spec:** spec-v1 5장(과목·문제 출처), 9장(근거 필수, 흐린 사진, 큰 PDF는 범위만, 조각 처리), 11장(그룹 공유 범위), 12장 화면 11·12·25·31·35, 14장(보관: 압축 학기 끝까지), 15장.

**확인한 사실 (ai.google.dev, 2026-10-18):** generateContent 현행. 이미지 jpeg/png/webp/heic/heif, 인라인 요청 합계 20MB. PDF 최대 50MB·1000쪽, 쪽당 258토큰, Files API 업로드 `POST /upload/v1beta/files`(resumable: start → `x-goog-upload-url` → upload,finalize), 파일 보관 48시간.

## Global Constraints
- M1~M3a 규칙 전부. 새 표 RLS = `is_approved()` + (내 것 또는 내 그룹 공유분). 수정·삭제는 올린 사람만
- 자료 종류(고정): `textbook`(교과서 PDF, 공유) · `past_exam`(기출, 공유) · `notice`(범위표·시험 공지, 공유) · `notes`(필기 사진, 개인) · `workbook`(문제집 사진, 개인)
- 파일 제한: 사진 한 번에 최대 20장(각 줄인 뒤), PDF 50MB·1000쪽. 넘으면 올리기 전에 막고 이유 표시
- Storage 버킷 `materials`(비공개). 경로 `u/{user_id}/{material_id}/{n}.{ext}`
- 개념 근거는 반드시 쪽(PDF) 또는 사진 번호. 근거 없는 개념은 저장 안 함
- 흐림 판정: AI가 사진마다 `readable: false`와 이유를 주면 그 사진 번호를 "다시 찍어 주세요" 목록에 올림. 나머지는 바로 반영
- 문구: `AI가 읽는 중이에요` + `12/30쪽`, 실패 `읽지 못했어요. 다시 시도해 주세요.`, 흐림 `3번째 사진이 흐려요. 그 장만 다시 찍어 주세요.`

## Review Focus
1. 남의 개인 필기 사진·개념을 그룹 친구가 봄 → RLS·Storage 정책 검사
2. 읽는 도중 앱 종료 → 다음에 열면 이어서(진행 칸 기준), 같은 쪽 두 번 처리 안 함(조각 번호 저장 후 다음)
3. 같은 조각을 두 화면(아이폰·아이패드)이 동시에 처리 → 한 번만(행 잠금 `claimed_at` 30초)
4. Gemini 파일 48시간 만료 → 다시 올림
5. 사진 0장·PDF 아닌 파일·50MB 초과 → 올리기 전에 막음

## Tasks (요약)
1. **0006 SQL**: groups, profiles.group_id, `my_group()`, materials, material_pages(진행·흐림), concepts, exam_trends, class_notes(오늘 어려웠던 것), storage 버킷·정책 + 자기 정리 검사 스크립트 → 사용자가 돌아와서 실행
2. **업로드 라이브러리**: 사진 줄이기 `shrinkImage(file) → Blob`, 검사 `checkFiles(kind, files)`, Storage 업로드(진행률)
3. **Gemini 확장**: `uploadFile(key, bytes, mime) → {uri, expiresAt}`, `generateJson`에 `parts`(inline·file) 허용
4. **읽기 API**: `POST /api/materials` (행 만들기 → 업로드 경로 반환), `POST /api/materials/:id/read` (조각 하나: 잠금 → 범위 쪽/사진 → Gemini → 개념·흐림·경향 저장 → 진행률)
5. **화면**: 자료 올리기(종류 → 과목 → 파일 → 올리는 중), 읽는 중(진행 막대), 결과(개념 수·근거, 기출 경향 숫자, 흐린 사진 다시 찍기), 필기 뒤 "오늘 어려웠던 거 있어요?" 한 번 묻기, 자료함(내 것/그룹 것, 상태, 삭제)
6. **홈 연결**: 시험 있음 + 자료 없음 → "자료 올리기", 읽는 중 자료 있음 → 진행 배너
7. 갤러리·e2e·검토·병합(0006 실행 후)
