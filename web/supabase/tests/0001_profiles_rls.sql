-- Run in the Supabase SQL editor (works whether or not it runs as one transaction).
-- Creates two fake accounts, checks permissions, deletes the accounts, shows PASS/FAIL.
-- Results live in schema rls_test, which the app API does not expose; dropped on the next run.

delete from auth.users where email in ('a@rls.test', 'b@rls.test');
drop schema if exists rls_test cascade;
create schema rls_test;
create table rls_test.r (check_name text, got text, expected text);
grant usage on schema rls_test to authenticated;
grant all on rls_test.r to authenticated;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@rls.test'),
  ('00000000-0000-0000-0000-00000000000b', 'b@rls.test');

insert into rls_test.r select '0 sign-up trigger made both rows', count(*)::text, '2'
  from public.profiles where id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');

do $$
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
  set local role authenticated;

  insert into rls_test.r select '1 A cannot see B', count(*)::text, '0'
    from public.profiles where id = '00000000-0000-0000-0000-00000000000b';

  update public.profiles set school = '경성고', grade = 2 where id = '00000000-0000-0000-0000-00000000000a';
  insert into rls_test.r select '2 A saves own school/grade', coalesce(school || '/' || grade, 'not saved'), '경성고/2'
    from public.profiles where id = '00000000-0000-0000-0000-00000000000a';

  with u as (update public.profiles set school = 'x' where id = '00000000-0000-0000-0000-00000000000b' returning 1)
  insert into rls_test.r select '3 A cannot edit B', count(*)::text, '0' from u;

  begin
    update public.profiles set status = 'approved' where id = '00000000-0000-0000-0000-00000000000a';
    insert into rls_test.r values ('4 A cannot approve self', 'updated', 'denied');
  exception when insufficient_privilege then
    insert into rls_test.r values ('4 A cannot approve self', 'denied', 'denied');
  end;

  begin
    update public.profiles set is_admin = true where id = '00000000-0000-0000-0000-00000000000a';
    insert into rls_test.r values ('5 A cannot make self admin', 'updated', 'denied');
  exception when insufficient_privilege then
    insert into rls_test.r values ('5 A cannot make self admin', 'denied', 'denied');
  end;

  begin
    insert into public.profiles (id) values ('00000000-0000-0000-0000-00000000000c');
    insert into rls_test.r values ('6 A cannot insert profiles', 'inserted', 'denied');
  exception when insufficient_privilege then
    insert into rls_test.r values ('6 A cannot insert profiles', 'denied', 'denied');
  end;

  reset role;
end $$;

delete from auth.users where email in ('a@rls.test', 'b@rls.test');
revoke all on rls_test.r from authenticated;
revoke usage on schema rls_test from authenticated;

select check_name, got, expected, case when got = expected then 'PASS' else 'FAIL' end as result
from rls_test.r order by check_name;
