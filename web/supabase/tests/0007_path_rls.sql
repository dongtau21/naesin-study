-- Run after 0007. Self-cleaning; PASS/FAIL per check. A, B same group; A owns a textbook concept and private notes concept.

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
update public.profiles set status = 'approved', grade = 2, school = '경성고'
  where id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');

do $$
declare g uuid; t uuid; n uuid; ct uuid; cn uuid; qt uuid; qn uuid;
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
  set local role authenticated;
  g := public.ensure_my_group();
  insert into public.materials (owner_id, group_id, kind, subject, title, mime, file_count, bytes)
    values ('00000000-0000-0000-0000-00000000000a', g, 'textbook', 'english', '교과서', 'application/pdf', 1, 1) returning id into t;
  insert into public.materials (owner_id, kind, subject, title, mime, file_count, bytes)
    values ('00000000-0000-0000-0000-00000000000a', 'notes', 'english', '필기', 'image/jpeg', 1, 1) returning id into n;
  insert into public.concepts (material_id, name, summary, evidence, page) values (t, '현재완료', 's', '1쪽', 1) returning id into ct;
  insert into public.concepts (material_id, name, summary, evidence, photo) values (n, '내 필기 개념', 's', '사진 1', 1) returning id into cn;
  insert into public.questions (concept_id, type, prompt, answer, evidence) values (ct, 'ox', 'q', 'true', '1쪽') returning id into qt;
  insert into public.questions (concept_id, type, prompt, answer, evidence) values (cn, 'ox', 'q', 'true', '사진 1') returning id into qn;
  insert into rls_test.ids values ('ct', ct), ('cn', cn), ('qt', qt), ('qn', qn);
  reset role;
end $$;

do $$
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
  set local role authenticated;
  perform public.ensure_my_group();
  insert into rls_test.r select '1 B sees textbook questions', count(*)::text, '1' from public.questions where id = (select v from rls_test.ids where k = 'qt');
  insert into rls_test.r select '2 B cannot see A notes questions', count(*)::text, '0' from public.questions where id = (select v from rls_test.ids where k = 'qn');
  insert into public.questions (concept_id, type, prompt, answer, evidence) values ((select v from rls_test.ids where k = 'ct'), 'ox', 'b made', 'true', '1쪽');
  insert into rls_test.r select '3 B can add questions for shared concept', count(*)::text, '1' from public.questions where prompt = 'b made';
  with u as (update public.questions set prompt = 'hacked' where id = (select v from rls_test.ids where k = 'qt') returning 1)
  insert into rls_test.r select '3b B cannot edit A questions', count(*)::text, '0' from u;
  begin
    insert into public.questions (concept_id, type, prompt, answer, evidence) values ((select v from rls_test.ids where k = 'cn'), 'ox', 'x', 'true', '1');
    insert into rls_test.r values ('3c B cannot add to A private concept', 'inserted', 'denied');
  exception when insufficient_privilege then
    insert into rls_test.r values ('3c B cannot add to A private concept', 'denied', 'denied');
  end;
  insert into rls_test.r select '8 claim skips concepts that have questions', coalesce(array_length(public.claim_concepts(array[(select v from rls_test.ids where k = 'ct')]), 1), 0)::text, '0';
  insert into public.concept_progress (user_id, concept_id, state) values ('00000000-0000-0000-0000-00000000000b', (select v from rls_test.ids where k = 'ct'), 'learning');
  insert into rls_test.r select '4 B tracks own progress on shared concept', count(*)::text, '1' from public.concept_progress where user_id = '00000000-0000-0000-0000-00000000000b';
  begin
    insert into public.concept_progress (user_id, concept_id) values ('00000000-0000-0000-0000-00000000000b', (select v from rls_test.ids where k = 'cn'));
    insert into rls_test.r values ('5 B cannot track A private concept', 'inserted', 'denied');
  exception when insufficient_privilege then
    insert into rls_test.r values ('5 B cannot track A private concept', 'denied', 'denied');
  end;
  insert into public.daily_plans (user_id, study_date, condition, minutes) values ('00000000-0000-0000-0000-00000000000b', current_date, 2, 30);
  insert into rls_test.r select '6 B saves own plan', count(*)::text, '1' from public.daily_plans where user_id = '00000000-0000-0000-0000-00000000000b';
  reset role;
end $$;

do $$
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
  set local role authenticated;
  insert into rls_test.r select '7 A cannot see B plan', count(*)::text, '0' from public.daily_plans where user_id = '00000000-0000-0000-0000-00000000000b';
  reset role;
end $$;

delete from auth.users where email in ('a@rls.test', 'b@rls.test');
delete from public.groups g where not exists (select 1 from public.profiles p where p.group_id = g.id);
revoke all on rls_test.r, rls_test.ids from authenticated;
revoke usage on schema rls_test from authenticated;

select check_name, got, expected, case when got = expected then 'PASS' else 'FAIL' end as result
from rls_test.r order by check_name;
