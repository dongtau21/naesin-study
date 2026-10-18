-- Run after 0009. Self-cleaning; PASS/FAIL per check. A saves answers and a report; B can't see A's.

delete from auth.users where email in ('a@rls.test', 'b@rls.test');
drop schema if exists rls_test cascade;
create schema rls_test;
create table rls_test.r (check_name text, got text, expected text);
create table rls_test.ids (k text primary key, v uuid);
grant usage on schema rls_test to authenticated;
grant all on rls_test.r, rls_test.ids to authenticated;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@rls.test'),
  ('00000000-0000-0000-0000-00000000000b', 'b@rls.test');
update public.profiles set status = 'approved', grade = 2, school = '테스트고'
  where id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');

do $$
declare g uuid; t uuid; c uuid; q uuid;
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
  set local role authenticated;
  g := public.ensure_my_group();
  insert into public.materials (owner_id, group_id, kind, subject, title, mime, file_count, bytes)
    values ('00000000-0000-0000-0000-00000000000a', g, 'textbook', 'english', '교과서', 'application/pdf', 1, 1) returning id into t;
  insert into public.concepts (material_id, subject, name, summary, evidence, page) values (t, 'english', '현재완료', 's', '1쪽', 1) returning id into c;
  perform public.claim_concepts(array[c]);
  insert into public.questions (concept_id, type, prompt, answer, evidence) values (c, 'ox', 'q', 'true', '1쪽') returning id into q;
  insert into public.answers (question_id, concept_id, study_date, stone_id, correct, ms) values (q, c, current_date, 's1', true, 4000);
  insert into public.question_reports (question_id, reason) values (q, 'typo');
  insert into rls_test.r select '1 A sees own answer', count(*)::text, '1' from public.answers;
  insert into rls_test.ids values ('q', q), ('c', c);
  reset role;
end $$;

do $$
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
  set local role authenticated;
  insert into rls_test.r select '2 B cannot see A answers', count(*)::text, '0' from public.answers;
  insert into rls_test.r select '3 B cannot see A reports', count(*)::text, '0' from public.question_reports;
  begin
    insert into public.answers (user_id, question_id, concept_id, study_date, stone_id, correct, ms)
      values ('00000000-0000-0000-0000-00000000000a', (select v from rls_test.ids where k = 'q'), (select v from rls_test.ids where k = 'c'), current_date, 's1', true, 1);
    insert into rls_test.r values ('4 B cannot write answers as A', 'inserted', 'denied');
  exception when insufficient_privilege then
    insert into rls_test.r values ('4 B cannot write answers as A', 'denied', 'denied');
  end;
  reset role;
end $$;

delete from auth.users where email in ('a@rls.test', 'b@rls.test');
delete from public.groups where school_key = '테스트고' and grade = 2;
revoke all on rls_test.r, rls_test.ids from authenticated;
revoke usage on schema rls_test from authenticated;

select check_name, got, expected, case when got = expected then 'PASS' else 'FAIL' end as result
from rls_test.r order by check_name;
