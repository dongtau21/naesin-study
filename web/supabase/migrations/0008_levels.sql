-- "내 상태" survey: how I'm doing in each exam subject, my last and target grade, and my study habit.
-- Used by the planner (where to start, how hard) and by the lever's starting position.

alter table public.exam_subjects
  add column if not exists level smallint check (level between 0 and 4),          -- 0 처음 배우는 느낌 … 4 자신 있어요
  add column if not exists last_grade smallint check (last_grade between 1 and 9), -- null = 몰라요
  add column if not exists target_grade smallint check (target_grade between 1 and 9);

alter table public.profiles
  add column if not exists study_habit text check (study_habit in ('daily', 'cram', 'none'));

grant update (study_habit) on public.profiles to authenticated;

-- ── Question generation hardening (M4a review) ──────────────────────────────
-- Concepts that keep failing (no question survives the double check) are skipped for 12 hours,
-- so an open /prepare screen can't spend the AI limit on them over and over.
alter table public.generation_claims
  add column if not exists failures int not null default 0,
  add column if not exists failed_at timestamptz;

create or replace function public.claim_concepts(ids uuid[])
returns uuid[] language plpgsql security definer set search_path = '' as $$
declare got uuid[] := '{}'; c uuid;
begin
  if not public.is_approved() then return got; end if;
  foreach c in array (coalesce(ids, '{}'::uuid[]))[1:3] loop
    continue when not public.can_see_concept(c);
    continue when exists (select 1 from public.questions q where q.concept_id = c);
    -- 3 minutes: longer than one generate call (120s), so a slow call never loses its claim
    insert into public.generation_claims (concept_id, claimed_by) values (c, (select auth.uid()))
      on conflict (concept_id) do update set claimed_by = excluded.claimed_by, claimed_at = now()
      where public.generation_claims.claimed_at < now() - interval '3 minutes'
        and not (public.generation_claims.failures >= 2 and public.generation_claims.failed_at > now() - interval '12 hours');
    if found then got := got || c; end if;
  end loop;
  return got;
end;
$$;

-- The caller's claimed concepts that produced nothing usable.
create or replace function public.mark_concepts_failed(ids uuid[])
returns void language sql security definer set search_path = '' as $$
  update public.generation_claims set failures = failures + 1, failed_at = now()
  where concept_id = any(coalesce(ids, '{}')) and claimed_by = (select auth.uid());
$$;

-- Which of these concepts are resting after repeated failures (left out of "still to make").
create or replace function public.resting_concepts(ids uuid[])
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(concept_id), '{}') from public.generation_claims
  where concept_id = any(coalesce(ids, '{}')) and failures >= 2 and failed_at > now() - interval '12 hours'
    and public.can_see_concept(concept_id);
$$;

-- Only whoever currently holds the generation claim may add questions (no junk "verified" rows from others).
create or replace function public.holds_claim(c uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.generation_claims g where g.concept_id = c and g.claimed_by = (select auth.uid()));
$$;

revoke all on function public.mark_concepts_failed(uuid[]), public.resting_concepts(uuid[]), public.holds_claim(uuid) from public, anon;
grant execute on function public.mark_concepts_failed(uuid[]), public.resting_concepts(uuid[]), public.holds_claim(uuid) to authenticated;

drop policy if exists "questions: add for visible concepts" on public.questions;
drop policy if exists "questions: add while holding the claim" on public.questions;
create policy "questions: add while holding the claim" on public.questions for insert to authenticated
  with check (public.is_approved() and public.can_see_concept(concept_id) and public.holds_claim(concept_id));
