-- Run in the Supabase SQL editor after 0005. Self-cleaning; shows PASS/FAIL per check.
-- A = approved, B = approved (another friend), C = pending.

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
update public.profiles set status = 'approved'
  where id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');
insert into public.exams (id, user_id, name, exam_date)
  values ('00000000-0000-0000-0000-0000000000eb', '00000000-0000-0000-0000-00000000000b', '2학기 기말고사', current_date + 30);
insert into public.ai_keys (user_id, ciphertext, iv, tag, last4)
  values ('00000000-0000-0000-0000-00000000000b', 'x', 'y', 'z', 'abcd');

-- as A
do $$
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
  set local role authenticated;

  insert into public.schedules (user_id, raw) values ('00000000-0000-0000-0000-00000000000a', '학교 8시');
  insert into rls_test.r select '1 A saves own schedule', count(*)::text, '1'
    from public.schedules where user_id = '00000000-0000-0000-0000-00000000000a';

  insert into rls_test.r select '2 A cannot read B exam', count(*)::text, '0' from public.exams
    where user_id = '00000000-0000-0000-0000-00000000000b';

  insert into rls_test.r select '3 A cannot read B key', count(*)::text, '0' from public.ai_keys
    where user_id = '00000000-0000-0000-0000-00000000000b';

  begin
    insert into public.exam_subjects (exam_id, subject) values ('00000000-0000-0000-0000-0000000000eb', 'english');
    insert into rls_test.r values ('4 A cannot add subject to B exam', 'inserted', 'denied');
  exception when insufficient_privilege then
    insert into rls_test.r values ('4 A cannot add subject to B exam', 'denied', 'denied');
  end;

  reset role;
end $$;

-- as C (pending)
do $$
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
  set local role authenticated;
  begin
    insert into public.schedules (user_id, raw) values ('00000000-0000-0000-0000-00000000000c', 'x');
    insert into rls_test.r values ('5 pending C cannot save', 'inserted', 'denied');
  exception when insufficient_privilege then
    insert into rls_test.r values ('5 pending C cannot save', 'denied', 'denied');
  end;
  reset role;
end $$;

delete from auth.users where email in ('a@rls.test', 'b@rls.test', 'c@rls.test');
revoke all on rls_test.r from authenticated;
revoke usage on schema rls_test from authenticated;

select check_name, got, expected, case when got = expected then 'PASS' else 'FAIL' end as result
from rls_test.r order by check_name;
