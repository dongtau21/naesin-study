-- Run in the Supabase SQL editor after 0008. Self-cleaning; shows PASS/FAIL per check.
-- A (테스트고 2학년) shares a textbook concept. B (same group) can add questions only while holding the claim.
-- A concept that fails twice rests (not claimable, listed by resting_concepts).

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

-- A: shared textbook with two concepts
do $$
declare g uuid; t uuid; c1 uuid; c2 uuid;
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
  set local role authenticated;
  g := public.ensure_my_group();
  insert into public.materials (owner_id, group_id, kind, subject, title, mime, file_count, bytes)
    values ('00000000-0000-0000-0000-00000000000a', g, 'textbook', 'english', '영어 교과서', 'application/pdf', 1, 1000) returning id into t;
  insert into public.concepts (material_id, subject, name, summary, evidence, page) values (t, 'english', '현재완료', '설명', '12쪽', 12) returning id into c1;
  insert into public.concepts (material_id, subject, name, summary, evidence, page) values (t, 'english', '수일치', '설명', '13쪽', 13) returning id into c2;
  insert into rls_test.ids values ('c1', c1), ('c2', c2);

  -- survey columns
  update public.profiles set study_habit = 'daily' where id = '00000000-0000-0000-0000-00000000000a';
  insert into rls_test.r select '0 study_habit saved', study_habit, 'daily' from public.profiles where id = '00000000-0000-0000-0000-00000000000a';
  reset role;
end $$;

-- B: no claim → cannot add; claim → can add
do $$
declare c1 uuid := (select v from rls_test.ids where k = 'c1'); got uuid[];
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
  set local role authenticated;
  begin
    insert into public.questions (concept_id, type, prompt, answer, evidence, verified) values (c1, 'ox', '가짜?', 'true', '1쪽', true);
    insert into rls_test.r values ('1 no claim: cannot add questions', 'inserted', 'denied');
  exception when insufficient_privilege then
    insert into rls_test.r values ('1 no claim: cannot add questions', 'denied', 'denied');
  end;
  got := public.claim_concepts(array[c1]);
  insert into rls_test.r values ('2 B claims the concept', (c1 = any(got))::text, 'true');
  insert into public.questions (concept_id, type, prompt, answer, evidence, verified) values (c1, 'ox', '진짜?', 'true', '1쪽', true);
  insert into rls_test.r select '3 holding the claim: can add', count(*)::text, '1' from public.questions where concept_id = c1;
  insert into rls_test.r values ('4 null ids do not error', coalesce(array_length(public.claim_concepts(null), 1), 0)::text, '0');
  reset role;
end $$;

-- A concept failing twice rests
do $$
declare c2 uuid := (select v from rls_test.ids where k = 'c2'); got uuid[];
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
  set local role authenticated;
  perform public.claim_concepts(array[c2]);
  perform public.mark_concepts_failed(array[c2]);
  perform public.mark_concepts_failed(array[c2]);
  insert into rls_test.r values ('5 resting after two failures', (c2 = any(public.resting_concepts(array[c2])))::text, 'true');
  reset role;
end $$;

-- even after the claim window, a resting concept is not claimable
update public.generation_claims set claimed_at = now() - interval '10 minutes' where concept_id = (select v from rls_test.ids where k = 'c2');
do $$
declare c2 uuid := (select v from rls_test.ids where k = 'c2');
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
  set local role authenticated;
  insert into rls_test.r values ('6 resting concept not claimable', coalesce(array_length(public.claim_concepts(array[c2]), 1), 0)::text, '0');
  reset role;
end $$;

delete from auth.users where email in ('a@rls.test', 'b@rls.test');
delete from public.groups where school_key = '테스트고' and grade = 2;
revoke all on rls_test.r, rls_test.ids from authenticated;
revoke usage on schema rls_test from authenticated;

select check_name, got, expected, case when got = expected then 'PASS' else 'FAIL' end as result
from rls_test.r order by check_name;
