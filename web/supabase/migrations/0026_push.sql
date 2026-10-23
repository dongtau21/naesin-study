-- 알림(홈 화면 앱 푸시). Safe to re-run. 0024 다음에 실행.
-- 15분마다 Supabase(pg_cron)가 앱의 /api/push/tick 을 깨우고, 앱이 사람마다 lib/notify.ts 규칙으로 보낼 말을 고른다.
-- 비밀 토큰·푸시 서명 키는 이 데이터베이스 안에서만 만들고 보관한다 (Vercel 환경 변수 필요 없음).

create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pgcrypto with schema extensions;

-- ── 설정 한 줄: 깨우기 토큰 + 푸시 서명 키(VAPID). 아무도 직접 못 읽음 ──
create table if not exists public.push_config (
  id int primary key check (id = 1),
  secret text not null,
  vapid_public text,
  vapid_private text
);
alter table public.push_config enable row level security;
revoke all on public.push_config from public, anon, authenticated;
insert into public.push_config (id, secret) values (1, encode(extensions.gen_random_bytes(24), 'hex')) on conflict (id) do nothing;

-- ── 내 기기들 (폰·아이패드마다 하나) ──
create table if not exists public.push_subs (
  endpoint text primary key check (char_length(endpoint) between 10 and 1000),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  created_at timestamptz not null default now()
);
alter table public.push_subs enable row level security;
revoke all on public.push_subs from anon, authenticated;
grant select, insert, update, delete on public.push_subs to authenticated;
drop policy if exists "push_subs: own" on public.push_subs;
create policy "push_subs: own" on public.push_subs for all to authenticated
  using (user_id = (select auth.uid())) with check (public.is_approved() and user_id = (select auth.uid()));

-- ── 오늘 상황 (홈의 오늘 할 일이 갱신) ──
create table if not exists public.push_state (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  state jsonb not null default '{}'::jsonb check (pg_column_size(state) < 2000),
  updated_at timestamptz not null default now()
);
alter table public.push_state enable row level security;
revoke all on public.push_state from anon, authenticated;
grant select, insert, update on public.push_state to authenticated;
drop policy if exists "push_state: own" on public.push_state;
create policy "push_state: own" on public.push_state for all to authenticated
  using (user_id = (select auth.uid())) with check (public.is_approved() and user_id = (select auth.uid()));

-- ── 보낸 기록 (하루 8개·같은 종류 한 번) ──
create table if not exists public.push_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  study_date date not null,
  kind text not null check (char_length(kind) <= 20),
  sent_at timestamptz not null default now()
);
create index if not exists push_log_user_day on public.push_log (user_id, study_date);
alter table public.push_log enable row level security;
revoke all on public.push_log from anon, authenticated;
grant select on public.push_log to authenticated;
drop policy if exists "push_log: own" on public.push_log;
create policy "push_log: own" on public.push_log for select to authenticated using (user_id = (select auth.uid()));

-- 공개 키 (기기 등록에 필요). 아직 없으면 null → 앱이 만들어 push_init_vapid로 한 번 넣는다.
create or replace function public.push_public_key()
returns text language sql stable security definer set search_path = '' as $$
  select vapid_public from public.push_config where id = 1 and public.is_approved();
$$;
revoke all on function public.push_public_key() from public, anon;
grant execute on function public.push_public_key() to authenticated;

create or replace function public.push_init_vapid(pub text, priv text)
returns boolean language sql volatile security definer set search_path = '' as $$
  update public.push_config set vapid_public = pub, vapid_private = priv
  where id = 1 and vapid_public is null and public.is_approved() and char_length(pub) between 40 and 200 and char_length(priv) between 20 and 100
  returning true;
$$;
revoke all on function public.push_init_vapid(text, text) from public, anon;
grant execute on function public.push_init_vapid(text, text) to authenticated;

-- 서버가 보낼 때 쓰는 키: 깨우기 토큰이 맞거나(15분 깨우기), 승인된 사람이 '시험 알림'을 누를 때
create or replace function public.push_keys(token text default null)
returns table (pub text, priv text) language sql stable security definer set search_path = '' as $$
  select vapid_public, vapid_private from public.push_config
  where id = 1 and (secret = token or (token is null and public.is_approved()));
$$;
revoke all on function public.push_keys(text) from public;
grant execute on function public.push_keys(text) to anon, authenticated;

-- 15분마다: 알림을 켠 사람들의 기기·설정·오늘 상황·기록을 한 번에
create or replace function public.push_due(token text)
returns table (
  user_id uuid, endpoint text, p256dh text, auth text, notify jsonb, state jsonb,
  studied_today boolean, studied_yesterday boolean, kinds_today text[], last_sent timestamptz,
  rival_name text, rival_gap int
) language plpgsql stable security definer set search_path = '' as $$
declare
  today date := ((now() at time zone 'Asia/Seoul') - interval '4 hours')::date;
  monday date := today - ((extract(isodow from today))::int - 1);
begin
  if not exists (select 1 from public.push_config c where c.id = 1 and c.secret = token) then
    raise exception 'bad token';
  end if;
  return query
  with people as (
    select distinct s.user_id from public.push_subs s
    join public.profiles p on p.id = s.user_id
    where coalesce((p.prefs -> 'notify' ->> 'on')::boolean, false)
  ),
  week as (
    select a.user_id, coalesce((sum(a.ms) / 60000)::int, 0) + 2 * (count(*) filter (where a.is_answer and a.correct))::int as score
    from public.study_activity a where a.study_date between monday and monday + 6 group by a.user_id
  ),
  rivals as (
    select distinct on (me.user_id) me.user_id, coalesce(op.name, '친구') as name,
      coalesce(w2.score, 0) - coalesce(w1.score, 0) as gap
    from people me
    join public.duels d on d.week = monday and d.status = 'accepted' and (d.from_user = me.user_id or d.to_user = me.user_id)
    join public.profiles op on op.id = case when d.from_user = me.user_id then d.to_user else d.from_user end
    left join week w1 on w1.user_id = me.user_id
    left join week w2 on w2.user_id = op.id
    order by me.user_id, coalesce(w2.score, 0) - coalesce(w1.score, 0) desc
  )
  select s.user_id, s.endpoint, s.p256dh, s.auth, p.prefs -> 'notify', coalesce(st.state, '{}'::jsonb),
    exists (select 1 from public.study_activity a where a.user_id = s.user_id and a.study_date = today)
      or exists (select 1 from public.live_study l where l.user_id = s.user_id and (l.started_at at time zone 'Asia/Seoul' - interval '4 hours')::date = today),
    exists (select 1 from public.study_activity a where a.user_id = s.user_id and a.study_date = today - 1),
    coalesce((select array_agg(g.kind) from public.push_log g where g.user_id = s.user_id and g.study_date = today), '{}'),
    (select max(g.sent_at) from public.push_log g where g.user_id = s.user_id),
    r.name, r.gap
  from people pe
  join public.push_subs s on s.user_id = pe.user_id
  join public.profiles p on p.id = s.user_id
  left join public.push_state st on st.user_id = s.user_id
  left join rivals r on r.user_id = s.user_id;
end;
$$;
revoke all on function public.push_due(text) from public;
grant execute on function public.push_due(text) to anon, authenticated;

-- 보냈다고 적기 (사람마다 한 번, 기기 수와 상관없이)
create or replace function public.push_mark(token text, u uuid, k text)
returns void language sql volatile security definer set search_path = '' as $$
  insert into public.push_log (user_id, study_date, kind)
  select u, ((now() at time zone 'Asia/Seoul') - interval '4 hours')::date, left(k, 20)
  where exists (select 1 from public.push_config c where c.id = 1 and c.secret = token);
$$;
revoke all on function public.push_mark(text, uuid, text) from public;
grant execute on function public.push_mark(text, uuid, text) to anon, authenticated;

-- 만료된 기기 지우기 (구독이 끊긴 폰)
create or replace function public.push_drop(token text, ep text)
returns void language sql volatile security definer set search_path = '' as $$
  delete from public.push_subs where endpoint = ep
  and exists (select 1 from public.push_config c where c.id = 1 and c.secret = token);
$$;
revoke all on function public.push_drop(text, text) from public;
grant execute on function public.push_drop(text, text) to anon, authenticated;

-- ── 15분마다 앱 깨우기 ──
do $$ begin
  perform cron.unschedule('naesin-push') where exists (select 1 from cron.job where jobname = 'naesin-push');
end $$;
select cron.schedule('naesin-push', '*/15 * * * *', $cron$
  select net.http_post(
    url := 'https://www.naesinstudy.cloud/api/push/tick',
    headers := jsonb_build_object('content-type', 'application/json', 'x-push-token', (select secret from public.push_config where id = 1)),
    body := '{}'::jsonb
  );
$cron$);
