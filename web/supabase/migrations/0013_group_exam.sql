-- 시험 일정 공유: the exam most friends in my school/grade registered (upcoming only), so I can take it as is.
-- Only approved callers, only their own group, only the exam (name, date, subjects, ranges). Safe to re-run.

create or replace function public.group_exam()
returns table (name text, exam_date date, subjects jsonb, friends int)
language sql
stable
security definer
set search_path = ''
as $$
  with me as (
    select public.school_key(school) as k, grade from public.profiles
    where id = (select auth.uid()) and status = 'approved'
  ),
  theirs as (
    select e.id, e.name, e.exam_date, e.created_at
    from public.exams e
    join public.profiles p on p.id = e.user_id
    join me on public.school_key(p.school) = me.k and p.grade = me.grade
    where p.id <> (select auth.uid()) and p.status = 'approved' and e.exam_date >= current_date
  ),
  best as (
    select t.name, t.exam_date, count(*)::int as friends, (array_agg(t.id order by t.created_at desc))[1] as latest
    from theirs t
    group by t.name, t.exam_date
    order by count(*) desc, max(t.created_at) desc
    limit 1
  )
  select b.name, b.exam_date,
    coalesce((select jsonb_agg(jsonb_build_object('subject', s.subject, 'range', s.range_text)) from public.exam_subjects s where s.exam_id = b.latest), '[]'::jsonb),
    b.friends
  from best b;
$$;
revoke all on function public.group_exam() from public, anon;
grant execute on function public.group_exam() to authenticated;
