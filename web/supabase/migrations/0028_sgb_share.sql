-- 생기부 리포트 친구 공개 (10-25 사용자: "친구 생기부도 보기 — 친구끼리 쓰는 거니까").
-- 주인이 입시 → 생기부 리포트에서 "친구에게 공개"를 켠 리포트만, 같은 학교 · 같은 학년 승인된 친구끼리 (group_board와 같은 묶음).
-- 리포트는 profiles.prefs.scores.profile.report (AI가 만든 요약, 생기부 파일 자체는 저장 안 함).
create or replace function public.group_sgb()
returns table (id uuid, name text, report jsonb)
language sql stable security definer set search_path = '' as $$
  with me as (
    select p.* from public.profiles p where p.id = (select auth.uid()) and p.status = 'approved'
  )
  select o.id, coalesce(o.name, '이름 없음'), o.prefs -> 'scores' -> 'profile' -> 'report'
  from public.profiles o, me
  where public.school_key(o.school) = public.school_key(me.school) and o.grade = me.grade and o.status = 'approved'
    and o.id <> me.id
    and (o.prefs -> 'scores' -> 'profile' ->> 'share') = 'true'
    and o.prefs -> 'scores' -> 'profile' -> 'report' is not null
  limit 50;
$$;
revoke all on function public.group_sgb() from public, anon;
grant execute on function public.group_sgb() to authenticated;
