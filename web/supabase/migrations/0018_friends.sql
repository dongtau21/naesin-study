-- 친구: what friends see of each other (원 §11: 연속일, 오늘 15분 했는지, 완주했는지 + 주간 순위·퀘스트 숫자),
-- and 찌르기 (one per friend per day). Nothing else about a friend is visible. Safe to re-run.

create table if not exists public.pokes (
  id bigint generated always as identity primary key,
  from_user uuid not null default auth.uid() references auth.users (id) on delete cascade,
  to_user uuid not null references auth.users (id) on delete cascade,
  day date not null,
  seen boolean not null default false,
  created_at timestamptz not null default now(),
  unique (from_user, to_user, day)
);
alter table public.pokes enable row level security;
revoke all on public.pokes from anon, authenticated;
grant select, insert, update on public.pokes to authenticated;

-- same approved school/grade group as me (not me)
create or replace function public.same_group(other uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles me join public.profiles o
      on public.school_key(o.school) = public.school_key(me.school) and o.grade = me.grade and o.status = 'approved'
    where me.id = (select auth.uid()) and me.status = 'approved' and o.id = other and o.id <> me.id
  );
$$;
revoke all on function public.same_group(uuid) from public, anon;
grant execute on function public.same_group(uuid) to authenticated;

drop policy if exists "pokes: send to a friend" on public.pokes;
create policy "pokes: send to a friend" on public.pokes for insert to authenticated
  with check (from_user = (select auth.uid()) and public.same_group(to_user));
drop policy if exists "pokes: mine" on public.pokes;
create policy "pokes: mine" on public.pokes for select to authenticated
  using (from_user = (select auth.uid()) or to_user = (select auth.uid()));
drop policy if exists "pokes: mark seen" on public.pokes;
create policy "pokes: mark seen" on public.pokes for update to authenticated
  using (to_user = (select auth.uid())) with check (to_user = (select auth.uid()));

-- days in a row with 15+ minutes (answers' study_date already uses the 4am boundary), ending today or yesterday
create or replace function public.streak_of(u uuid, today date)
returns int language plpgsql stable security definer set search_path = '' as $$
declare
  d date;
  n int := 0;
begin
  d := today;
  if not exists (select 1 from public.answers where user_id = u and study_date = d group by study_date having sum(ms) >= 900000) then
    d := today - 1;
  end if;
  loop
    exit when not exists (select 1 from public.answers where user_id = u and study_date = d group by study_date having sum(ms) >= 900000);
    n := n + 1;
    d := d - 1;
    exit when n > 365;
  end loop;
  return n;
end;
$$;
revoke all on function public.streak_of(uuid, date) from public, anon;

-- the group board: me and my friends (approved, same school/grade)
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
    coalesce((select (sum(ms) / 60000)::int from public.answers a where a.user_id = m.id and a.study_date = today), 0),
    coalesce((select jsonb_array_length(d.stones) > 0 and not exists (select 1 from jsonb_array_elements(d.stones) s where s->>'status' <> 'done')
              from public.daily_plans d where d.user_id = m.id and d.study_date = today), false),
    coalesce((select count(*)::int from public.answers a where a.user_id = m.id and a.study_date > today - 7), 0),
    coalesce((select (sum(ms) / 60000)::int from public.answers a where a.user_id = m.id and a.study_date > today - 7), 0),
    coalesce((select count(*) filter (where correct)::int from public.answers a where a.user_id = m.id and a.study_date > today - 7), 0),
    exists (select 1 from public.pokes k where k.from_user = (select auth.uid()) and k.to_user = m.id and k.day = today)
  from members m;
$$;
revoke all on function public.group_board(date) from public, anon;
grant execute on function public.group_board(date) to authenticated;
