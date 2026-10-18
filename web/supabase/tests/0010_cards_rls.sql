-- Run after 0010. Self-cleaning; PASS/FAIL per check. A keeps a card for a shared concept; B can't see or edit it.

delete from auth.users where email in ('a@rls.test', 'b@rls.test');
drop schema if exists rls_test cascade;
create schema rls_test;
create table rls_test.r (check_name text, got text, expected text);
grant usage on schema rls_test to authenticated;
grant all on rls_test.r to authenticated;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@rls.test'),
  ('00000000-0000-0000-0000-00000000000b', 'b@rls.test');
update public.profiles set status = 'approved', grade = 2, school = '테스트고'
  where id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');

do $$
declare g uuid; t uuid; c uuid;
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
  set local role authenticated;
  g := public.ensure_my_group();
  insert into public.materials (owner_id, group_id, kind, subject, title, mime, file_count, bytes)
    values ('00000000-0000-0000-0000-00000000000a', g, 'textbook', 'english', '교과서', 'application/pdf', 1, 1) returning id into t;
  insert into public.concepts (material_id, subject, name, summary, evidence, page) values (t, 'english', '현재완료', 's', '1쪽', 1) returning id into c;
  insert into public.cards (concept_id, due) values (c, current_date + 1);
  insert into rls_test.r select '1 A has a card', count(*)::text, '1' from public.cards;
  reset role;
end $$;

do $$
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
  set local role authenticated;
  insert into rls_test.r select '2 B cannot see A cards', count(*)::text, '0' from public.cards;
  with u as (update public.cards set due = current_date returning 1)
  insert into rls_test.r select '3 B cannot edit A cards', count(*)::text, '0' from u;
  reset role;
end $$;

delete from auth.users where email in ('a@rls.test', 'b@rls.test');
delete from public.groups where school_key = '테스트고' and grade = 2;
revoke all on rls_test.r from authenticated;
revoke usage on schema rls_test from authenticated;

select check_name, got, expected, case when got = expected then 'PASS' else 'FAIL' end as result
from rls_test.r order by check_name;
