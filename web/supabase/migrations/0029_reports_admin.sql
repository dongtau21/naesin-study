-- 관리자 패널 '신고' (10-25): 공부 팩 신고(범위 아님 · 빠짐 · 틀림)와 '이 문제 이상해요' 신고를 관리자가 보고 처리(지우기)한다.
-- 보기는 이미 0009 · 0019 정책으로 관리자에게 열려 있다. 여기서는 관리자만 지울 수 있게. Safe to re-run.
grant delete on public.pack_reports to authenticated;
drop policy if exists "pack_reports: admin clears" on public.pack_reports;
create policy "pack_reports: admin clears" on public.pack_reports for delete to authenticated
  using (public.am_admin());

grant delete on public.question_reports to authenticated;
drop policy if exists "question_reports: admin clears" on public.question_reports;
create policy "question_reports: admin clears" on public.question_reports for delete to authenticated
  using (public.am_admin());
