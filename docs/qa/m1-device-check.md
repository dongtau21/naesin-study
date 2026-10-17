# M1 실기기 확인 (2026-10-18)

| # | 확인 | 결과 |
|---|---|---|
| 1 | 아이폰 홈 화면 앱에서 구글 로그인 후 앱 안으로 복귀 | ✅ 로그인 후 "준비 중이에요"까지 도달 (사용자 보고) — 사파리로 튀었는지 여부는 사용자 확인 대기 |
| 2 | 주소창 없는 전체 화면 | 확인 대기 |
| 3 | 당겨서 새로고침 안 됨 | 확인 대기 |
| 4 | 아이패드에서 같은 계정·같은 상태 | 확인 대기 |

## 배포
- 진짜 주소: https://naesin-study.vercel.app (Vercel 팀 `ngsim0421`, main 브랜치)
- 테스트 주소: main 외 브랜치 push → `naesin-study-*-ngsim0421.vercel.app`
- Supabase Redirect URLs: localhost:3000, 진짜 주소, 테스트 주소 패턴 `https://naesin-study-*-ngsim0421.vercel.app/**`
