-- 찌르기 알림: 친구를 찌르면 그 친구 기기에 바로 푸시. Safe to re-run. 0026 다음에 실행.
-- 오늘 내가 그 친구를 찌른 기록이 있고(0018 pokes), 같은 반 친구이고, 그 친구가 알림을 켰을 때만 그 친구의 기기 목록을 준다.

create or replace function public.push_poke_targets(friend uuid)
returns table (endpoint text, p256dh text, auth text, notify jsonb, from_name text)
language sql stable security definer set search_path = '' as $$
  select s.endpoint, s.p256dh, s.auth, p.prefs -> 'notify', coalesce(me.name, '친구')
  from public.push_subs s
  join public.profiles p on p.id = s.user_id
  join public.profiles me on me.id = (select auth.uid())
  where s.user_id = friend
    and public.same_group(friend)
    and coalesce((p.prefs -> 'notify' ->> 'on')::boolean, false)
    and exists (
      select 1 from public.pokes k
      where k.from_user = (select auth.uid()) and k.to_user = friend
        and k.day = ((now() at time zone 'Asia/Seoul') - interval '4 hours')::date
    );
$$;
revoke all on function public.push_poke_targets(uuid) from public, anon;
grant execute on function public.push_poke_targets(uuid) to authenticated;
