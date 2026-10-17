-- Run in the Supabase SQL editor after 0003. Self-cleaning; shows PASS/FAIL per check.

delete from auth.users where email in ('a@rls.test', 'b@rls.test');
drop schema if exists rls_test cascade;
create schema rls_test;
create table rls_test.r (check_name text, got text, expected text);
grant usage on schema rls_test to authenticated;
grant all on rls_test.r to authenticated;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@rls.test'),
  ('00000000-0000-0000-0000-00000000000b', 'b@rls.test');

do $$
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
  set local role authenticated;

  update public.profiles set prefs = '{"sound":false}' where id = '00000000-0000-0000-0000-00000000000a';
  insert into rls_test.r select '0 A saves own prefs', prefs::text, '{"sound": false}'
    from public.profiles where id = '00000000-0000-0000-0000-00000000000a';

  with u as (update public.profiles set prefs = '{"sound":true}' where id = '00000000-0000-0000-0000-00000000000b' returning 1)
  insert into rls_test.r select '1 A cannot edit B prefs', count(*)::text, '0' from u;

  insert into rls_test.r values ('2 pending A is not approved', public.is_approved()::text, 'false');

  begin
    update public.profiles set status = 'approved' where id = '00000000-0000-0000-0000-00000000000a';
    insert into rls_test.r values ('4 A still cannot approve self', 'updated', 'denied');
  exception when insufficient_privilege then
    insert into rls_test.r values ('4 A still cannot approve self', 'denied', 'denied');
  end;

  reset role;
end $$;

update public.profiles set status = 'approved' where id = '00000000-0000-0000-0000-00000000000a';

do $$
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
  set local role authenticated;
  insert into rls_test.r values ('3 approved A is approved', public.is_approved()::text, 'true');
  reset role;
end $$;

delete from auth.users where email in ('a@rls.test', 'b@rls.test');
revoke all on rls_test.r from authenticated;
revoke usage on schema rls_test from authenticated;

select check_name, got, expected, case when got = expected then 'PASS' else 'FAIL' end as result
from rls_test.r order by check_name;
