-- 팩 공부 기록: 팩(교과서·문제집 단원)으로 공부한 시간과 푼 문제. 지금까지는 옛 문제(answers)만 세어서
-- 팩으로 아무리 공부해도 연속·기록·친구 화면이 0이었다. 한 줄 = 한 걸음(개념 읽기 등) 또는 한 문제.
-- 연속(streak_of)과 친구 보드(group_board)가 answers + pack_activity를 함께 센다. Safe to re-run.
create table if not exists public.pack_activity (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  pack_id text not null check (char_length(pack_id) between 1 and 80),
  study_date date not null,
  kind text not null check (kind in ('step', 'answer')),
  correct boolean,
  ms int not null check (ms between 0 and 3600000),
  created_at timestamptz not null default now()
);
create index if not exists pack_activity_user_day on public.pack_activity (user_id, study_date);
alter table public.pack_activity enable row level security;
revoke all on public.pack_activity from anon, authenticated;
grant select, insert on public.pack_activity to authenticated;

drop policy if exists "pack_activity: own" on public.pack_activity;
create policy "pack_activity: own" on public.pack_activity for all to authenticated
  using (public.is_approved() and user_id = (select auth.uid()))
  with check (public.is_approved() and user_id = (select auth.uid()));

-- 하루 공부 시간·문제 수: 옛 문제 + 팩 (함수 안에서만 쓰는 내부 뷰)
create or replace view public.study_activity with (security_invoker = true) as
  select user_id, study_date, ms, correct, true as is_answer from public.answers
  union all
  select user_id, study_date, ms, correct, kind = 'answer' from public.pack_activity;
revoke all on public.study_activity from anon, authenticated;

create or replace function public.streak_of(u uuid, today date)
returns int language plpgsql stable security definer set search_path = '' as $$
declare
  d date;
  n int := 0;
begin
  d := today;
  if not exists (select 1 from public.study_activity where user_id = u and study_date = d group by study_date having sum(ms) >= 900000) then
    d := today - 1;
  end if;
  loop
    exit when not exists (select 1 from public.study_activity where user_id = u and study_date = d group by study_date having sum(ms) >= 900000);
    n := n + 1;
    d := d - 1;
    exit when n > 365;
  end loop;
  return n;
end;
$$;
revoke all on function public.streak_of(uuid, date) from public, anon;

create or replace function public.group_board(today date)
returns table (
  id uuid, name text, is_me boolean, streak int, today_minutes int, finished boolean,
  week_answers int, week_minutes int, week_correct int, poked_today boolean
)
language sql stable security definer set search_path = '' as $$
  with me as (
    select p.* from public.profiles p where p.id = (select auth.uid()) and p.status = 'approved'
  ), members as (
    select o.id, o.name from public.profiles o, me
    where public.school_key(o.school) = public.school_key(me.school) and o.grade = me.grade and o.status = 'approved'
    limit 50
  )
  select m.id, coalesce(m.name, '이름 없음'), m.id = (select auth.uid()),
    public.streak_of(m.id, today),
    coalesce((select (sum(ms) / 60000)::int from public.study_activity a where a.user_id = m.id and a.study_date = today), 0),
    coalesce((select jsonb_array_length(d.stones) > 0 and not exists (select 1 from jsonb_array_elements(d.stones) s where s->>'status' <> 'done')
              from public.daily_plans d where d.user_id = m.id and d.study_date = today), false),
    coalesce((select count(*) filter (where is_answer)::int from public.study_activity a where a.user_id = m.id and a.study_date > today - 7), 0),
    coalesce((select (sum(ms) / 60000)::int from public.study_activity a where a.user_id = m.id and a.study_date > today - 7), 0),
    coalesce((select count(*) filter (where is_answer and correct)::int from public.study_activity a where a.user_id = m.id and a.study_date > today - 7), 0),
    exists (select 1 from public.pokes k where k.from_user = (select auth.uid()) and k.to_user = m.id and k.day = today)
  from members m;
$$;
revoke all on function public.group_board(date) from public, anon;
grant execute on function public.group_board(date) to authenticated;
