-- Run in the Supabase SQL editor after 0006. Self-cleaning; shows PASS/FAIL per check.
-- Uses a made-up school so cleanup never touches real groups.
-- A (테스트고 2학년) shares a textbook. B ("테스트 고등학교" 2학년) and D (테스트고 2학년, never uploads) must see it.
-- C (다른테스트고) must not. Storage policies are checked in the app (Supabase blocks direct writes to storage tables).

delete from auth.users where email in ('a@rls.test', 'b@rls.test', 'c@rls.test', 'd@rls.test');
drop schema if exists rls_test cascade;
create schema rls_test;
create table rls_test.r (check_name text, got text, expected text);
create table rls_test.ids (k text primary key, v uuid);
grant usage on schema rls_test to authenticated;
grant all on rls_test.r, rls_test.ids to authenticated;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@rls.test'),
  ('00000000-0000-0000-0000-00000000000b', 'b@rls.test'),
  ('00000000-0000-0000-0000-00000000000c', 'c@rls.test'),
  ('00000000-0000-0000-0000-00000000000d', 'd@rls.test');
update public.profiles set status = 'approved', grade = 2, school = case id
    when '00000000-0000-0000-0000-00000000000b' then '테스트 고등학교'
    when '00000000-0000-0000-0000-00000000000c' then '다른테스트고'
    else '테스트고' end
  where id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b',
               '00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000d');

-- A: share a textbook, keep notes private
do $$
declare g uuid; t uuid; n uuid;
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
  set local role authenticated;
  g := public.ensure_my_group();
  insert into public.materials (owner_id, group_id, kind, subject, title, mime, file_count, bytes)
    values ('00000000-0000-0000-0000-00000000000a', g, 'textbook', 'english', '영어 교과서', 'application/pdf', 1, 1000) returning id into t;
  insert into public.materials (owner_id, kind, subject, title, mime, file_count, bytes)
    values ('00000000-0000-0000-0000-00000000000a', 'notes', 'english', '오늘 필기', 'image/jpeg', 2, 1000) returning id into n;
  insert into public.concepts (material_id, name, summary, evidence, page) values (t, '현재완료', '설명', '12쪽', 12);
  insert into rls_test.ids values ('group_a', g), ('textbook', t), ('notes', n);

  begin
    insert into public.materials (owner_id, group_id, kind, title, mime, file_count, bytes)
      values ('00000000-0000-0000-0000-00000000000a', g, 'notes', '공유된 필기?', 'image/jpeg', 1, 1);
    insert into rls_test.r values ('5 notes can never be shared', 'inserted', 'denied');
  exception when check_violation then
    insert into rls_test.r values ('5 notes can never be shared', 'denied', 'denied');
  end;
  reset role;
end $$;

-- B: same school written differently
do $$
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
  set local role authenticated;
  insert into rls_test.r select '0 테스트고 = 테스트 고등학교 group', (public.my_group_id() = v)::text, 'true' from rls_test.ids where k = 'group_a';
  insert into rls_test.r select '1 B sees A shared textbook', count(*)::text, '1'
    from public.materials m join rls_test.ids i on i.k = 'textbook' and m.id = i.v;
  insert into rls_test.r select '1b B sees its concept', count(*)::text, '1'
    from public.concepts c join rls_test.ids i on i.k = 'textbook' and c.material_id = i.v;
  insert into rls_test.r select '2 B cannot see A notes', count(*)::text, '0'
    from public.materials m join rls_test.ids i on i.k = 'notes' and m.id = i.v;
  with u as (update public.materials set title = 'hacked' where id = (select v from rls_test.ids where k = 'textbook') returning 1)
  insert into rls_test.r select '4 B cannot edit A textbook', count(*)::text, '0' from u;
  begin
    insert into public.concepts (material_id, name, summary, evidence, page)
      values ((select v from rls_test.ids where k = 'textbook'), '가짜', 'x', '1쪽', 1);
    insert into rls_test.r values ('6 B cannot add concepts to A material', 'inserted', 'denied');
  exception when insufficient_privilege then
    insert into rls_test.r values ('6 B cannot add concepts to A material', 'denied', 'denied');
  end;
  reset role;
end $$;

-- D: same school, never uploaded or "joined" anything
do $$
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000d","role":"authenticated"}', true);
  set local role authenticated;
  insert into rls_test.r select '8 D (never joined) sees shared textbook', count(*)::text, '1'
    from public.materials m join rls_test.ids i on i.k = 'textbook' and m.id = i.v;
  reset role;
end $$;

-- C: other school
do $$
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
  set local role authenticated;
  insert into rls_test.r select '3 other school cannot see textbook', count(*)::text, '0'
    from public.materials m join rls_test.ids i on i.k = 'textbook' and m.id = i.v;
  begin
    insert into public.materials (owner_id, group_id, kind, title, mime, file_count, bytes)
      values ('00000000-0000-0000-0000-00000000000c', (select v from rls_test.ids where k = 'group_a'), 'textbook', '남의 그룹', 'application/pdf', 1, 1);
    insert into rls_test.r values ('7 cannot post into another group', 'inserted', 'denied');
  exception when insufficient_privilege then
    insert into rls_test.r values ('7 cannot post into another group', 'denied', 'denied');
  end;
  reset role;
end $$;

delete from auth.users where email in ('a@rls.test', 'b@rls.test', 'c@rls.test', 'd@rls.test');
delete from public.groups where school_key in ('테스트고', '다른테스트고') and grade = 2;
revoke all on rls_test.r, rls_test.ids from authenticated;
revoke usage on schema rls_test from authenticated;

select check_name, got, expected, case when got = expected then 'PASS' else 'FAIL' end as result
from rls_test.r order by check_name;
