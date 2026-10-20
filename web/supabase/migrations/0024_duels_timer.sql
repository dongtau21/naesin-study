-- 친구 대결·리그·열품타식 타이머 (회의 2026-10-20). Safe to re-run. 0022(study_activity) 다음에 실행.
-- 점수 = 그 주 공부 시간(분) + 맞힌 문제 × 2  (팩 공부 + 옛 문제 + 타이머 시간 전부)

-- ── 지금 공부 중: 타이머·공부 화면이 1분마다 알린다 (2분 넘게 소식 없으면 끝난 것) ──
create table if not exists public.live_study (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  subject text not null check (char_length(subject) between 1 and 30),
  started_at timestamptz not null default now(),
  seen_at timestamptz not null default now()
);
alter table public.live_study enable row level security;
revoke all on public.live_study from anon, authenticated;
grant select, insert, update, delete on public.live_study to authenticated;
drop policy if exists "live_study: own" on public.live_study;
create policy "live_study: own" on public.live_study for all to authenticated
  using (user_id = (select auth.uid())) with check (public.is_approved() and user_id = (select auth.uid()));

-- 한 번 부르면 "지금 이 과목 공부 중" (2분 넘게 끊겼다가 다시면 시작 시각을 새로)
create or replace function public.live_ping(subj text)
returns void language sql volatile security definer set search_path = '' as $$
  insert into public.live_study (user_id, subject, started_at, seen_at)
  select (select auth.uid()), left(subj, 30), now(), now() where public.is_approved()
  on conflict (user_id) do update set
    subject = excluded.subject,
    seen_at = now(),
    started_at = case when public.live_study.seen_at < now() - interval '2 minutes' then now() else public.live_study.started_at end;
$$;
revoke all on function public.live_ping(text) from public, anon;
grant execute on function public.live_ping(text) to authenticated;

-- 우리 그룹에서 지금 공부 중인 사람 (나 포함)
create or replace function public.group_live()
returns table (id uuid, name text, subject text, started_at timestamptz, is_me boolean)
language sql stable security definer set search_path = '' as $$
  select p.id, coalesce(p.name, '이름 없음'), l.subject, l.started_at, p.id = (select auth.uid())
  from public.live_study l join public.profiles p on p.id = l.user_id
  where l.seen_at > now() - interval '2 minutes' and (p.id = (select auth.uid()) or public.same_group(p.id));
$$;
revoke all on function public.group_live() from public, anon;
grant execute on function public.group_live() to authenticated;

-- ── 주간 점수 ──
create or replace function public.week_score(u uuid, monday date)
returns int language sql stable security definer set search_path = '' as $$
  select case when u = (select auth.uid()) or public.same_group(u) then
    coalesce((select (sum(ms) / 60000)::int + 2 * (count(*) filter (where is_answer and correct))::int
              from public.study_activity a where a.user_id = u and a.study_date between monday and monday + 6), 0)
  else 0 end;
$$;
revoke all on function public.week_score(uuid, date) from public, anon;
grant execute on function public.week_score(uuid, date) to authenticated;

-- ── 1:1 주간 대결: 월요일(week)마다 한 번, 받은 사람이 수락하면 그 주 점수로 겨룬다 ──
create table if not exists public.duels (
  id bigint generated always as identity primary key,
  from_user uuid not null default auth.uid() references auth.users (id) on delete cascade,
  to_user uuid not null references auth.users (id) on delete cascade,
  week date not null,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  unique (from_user, to_user, week),
  check (from_user <> to_user)
);
alter table public.duels enable row level security;
revoke all on public.duels from anon, authenticated;
grant select, insert, update on public.duels to authenticated;
drop policy if exists "duels: challenge a friend" on public.duels;
create policy "duels: challenge a friend" on public.duels for insert to authenticated
  with check (public.is_approved() and from_user = (select auth.uid()) and public.same_group(to_user) and status = 'pending');
drop policy if exists "duels: mine" on public.duels;
create policy "duels: mine" on public.duels for select to authenticated
  using (from_user = (select auth.uid()) or to_user = (select auth.uid()));
drop policy if exists "duels: answer" on public.duels;
create policy "duels: answer" on public.duels for update to authenticated
  using (to_user = (select auth.uid())) with check (to_user = (select auth.uid()) and status in ('accepted', 'declined'));

-- 내 대결 (최근 8주): 상대 이름·내 점수·상대 점수
create or replace function public.my_duels(monday date)
returns table (id bigint, week date, other uuid, other_name text, i_sent boolean, status text, my_score int, their_score int)
language sql stable security definer set search_path = '' as $$
  select d.id, d.week,
    case when d.from_user = (select auth.uid()) then d.to_user else d.from_user end,
    coalesce(p.name, '이름 없음'),
    d.from_user = (select auth.uid()),
    d.status,
    public.week_score((select auth.uid()), d.week),
    public.week_score(case when d.from_user = (select auth.uid()) then d.to_user else d.from_user end, d.week)
  from public.duels d
  join public.profiles p on p.id = case when d.from_user = (select auth.uid()) then d.to_user else d.from_user end
  where (d.from_user = (select auth.uid()) or d.to_user = (select auth.uid())) and d.week > monday - 56
  order by d.week desc, d.id desc;
$$;
revoke all on function public.my_duels(date) from public, anon;
grant execute on function public.my_duels(date) to authenticated;

-- ── 그룹 리그: 티어 0~6 (브론즈→다이아). 주가 바뀌고 누가 처음 열면 지난주 순위로 정산:
--    상위 3명 승급, (6명 이상이면) 하위 3명 강등. 그다음 이번 주 순위를 돌려준다.
create table if not exists public.league (
  user_id uuid primary key references auth.users (id) on delete cascade,
  tier int not null default 0 check (tier between 0 and 6),
  week date not null
);
alter table public.league enable row level security;
revoke all on public.league from anon, authenticated;

create or replace function public.league_board(monday date)
returns table (id uuid, name text, is_me boolean, tier int, score int)
language plpgsql volatile security definer set search_path = '' as $$
declare
  members uuid[];
  n int;
  r record;
  k int := 0;
begin
  if not public.is_approved() then return; end if;
  select array_agg(o.id) into members from public.profiles me, public.profiles o
    where me.id = (select auth.uid()) and public.school_key(o.school) = public.school_key(me.school) and o.grade = me.grade and o.status = 'approved';
  n := coalesce(array_length(members, 1), 0);
  -- 처음 보는 사람은 브론즈로
  insert into public.league (user_id, tier, week) select u, 0, monday from unnest(members) u on conflict (user_id) do nothing;
  -- 지난주 정산 (아직 안 된 사람만)
  if exists (select 1 from public.league l where l.user_id = any (members) and l.week < monday) then
    for r in select u, public.week_score(u, monday - 7) s from unnest(members) u order by 2 desc loop
      k := k + 1;
      update public.league l set
        tier = least(6, greatest(0, l.tier + case when k <= 3 and r.s > 0 then 1 when n >= 6 and k > n - 3 then -1 else 0 end)),
        week = monday
      where l.user_id = r.u and l.week < monday;
    end loop;
  end if;
  return query
    select p.id, coalesce(p.name, '이름 없음'), p.id = (select auth.uid()), l.tier, public.week_score(p.id, monday)
    from public.profiles p join public.league l on l.user_id = p.id
    where p.id = any (members)
    order by 5 desc;
end;
$$;
revoke all on function public.league_board(date) from public, anon;
grant execute on function public.league_board(date) to authenticated;
