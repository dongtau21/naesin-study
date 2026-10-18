-- Run after 0011. Self-cleaning; PASS/FAIL per check. A is admin, B is a friend, C waits.

delete from auth.users where email in ('a@rls.test', 'b@rls.test', 'c@rls.test');
drop schema if exists rls_test cascade;
create schema rls_test;
create table rls_test.r (check_name text, got text, expected text);
grant usage on schema rls_test to authenticated;
grant all on rls_test.r to authenticated;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@rls.test'),
  ('00000000-0000-0000-0000-00000000000b', 'b@rls.test'),
  ('00000000-0000-0000-0000-00000000000c', 'c@rls.test');
update public.profiles set status = 'approved' where id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');
update public.profiles set is_admin = true where id = '00000000-0000-0000-0000-00000000000a';

do $$
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
  set local role authenticated;
  insert into rls_test.r select '1 friend sees nobody', count(*)::text, '0' from public.list_people();
  insert into rls_test.r select '2 friend cannot approve', public.set_person_status('00000000-0000-0000-0000-00000000000c', 'approved')::text, 'false';
  reset role;
end $$;

do $$
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
  set local role authenticated;
  insert into rls_test.r select '3 admin sees the waiting one', count(*)::text, '1' from public.list_people() where email = 'c@rls.test' and status = 'pending';
  insert into rls_test.r select '4 admin approves', public.set_person_status('00000000-0000-0000-0000-00000000000c', 'approved')::text, 'true';
  insert into rls_test.r select '5 admin cannot pause self', public.set_person_status('00000000-0000-0000-0000-00000000000a', 'paused')::text, 'false';
  insert into rls_test.r select '6 bad status refused', public.set_person_status('00000000-0000-0000-0000-00000000000c', 'boss')::text, 'false';
  reset role;
end $$;

insert into rls_test.r select '7 C is approved now', status, 'approved' from public.profiles where id = '00000000-0000-0000-0000-00000000000c';

update public.profiles set school = '테스트고등학교', grade = 2 where id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');
update public.profiles set school = '테스트 고', grade = 2 where id = '00000000-0000-0000-0000-00000000000c';
do $
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
  set local role authenticated;
  insert into rls_test.r select '8 B sees the 2 others in 테스트고 2학년', count(*)::text, '2' from public.my_group_members();
  reset role;
end $;
update public.profiles set status = 'pending' where id = '00000000-0000-0000-0000-00000000000c';
do $
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
  set local role authenticated;
  insert into rls_test.r select '9 waiting C sees nobody', count(*)::text, '0' from public.my_group_members();
  reset role;
end $;

delete from auth.users where email in ('a@rls.test', 'b@rls.test', 'c@rls.test');
select check_name, got, expected, case when got = expected then 'PASS' else 'FAIL' end as result from rls_test.r order by check_name;
