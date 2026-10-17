-- Run in the Supabase SQL editor. Everything rolls back; expected results are in comments.
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@rls.test'),
  ('00000000-0000-0000-0000-00000000000b', 'b@rls.test');

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

-- 1) A cannot see B. Expected: 0
select count(*) as a_sees_b from public.profiles where id = '00000000-0000-0000-0000-00000000000b';

-- 2) A can set own school/grade. Expected: 경성고 | 2
update public.profiles set school = '경성고', grade = 2 where id = '00000000-0000-0000-0000-00000000000a';
select school, grade from public.profiles where id = '00000000-0000-0000-0000-00000000000a';

-- 3) A cannot change B's row. Expected: UPDATE 0
update public.profiles set school = 'x' where id = '00000000-0000-0000-0000-00000000000b';

-- 4) A cannot approve themself. Expected: ERROR  permission denied for table profiles
update public.profiles set status = 'approved' where id = '00000000-0000-0000-0000-00000000000a';

rollback;
