-- Question bank (per concept, shared like its material), per-person concept progress, and daily plans.

create function public.can_see_concept(c uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.concepts x where x.id = c and public.can_see_material(x.material_id));
$$;
create function public.owns_concept(c uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.concepts x where x.id = c and public.owns_material(x.material_id));
$$;
revoke all on function public.can_see_concept(uuid), public.owns_concept(uuid) from public, anon;
grant execute on function public.can_see_concept(uuid), public.owns_concept(uuid) to authenticated;

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  concept_id uuid not null references public.concepts (id) on delete cascade,
  type text not null check (type in ('choice', 'ox', 'blank', 'order', 'match', 'essay')),
  prompt text not null check (char_length(prompt) between 1 and 1500),
  choices jsonb not null default '[]'::jsonb check (jsonb_typeof(choices) = 'array' and pg_column_size(choices) < 8192),
  answer jsonb not null check (pg_column_size(answer) < 4096),
  explanation text not null default '' check (char_length(explanation) <= 1000),
  evidence text not null check (char_length(evidence) between 1 and 120),
  difficulty smallint not null default 1 check (difficulty between 1 and 3),
  verified boolean not null default false,
  created_at timestamptz not null default now()
);
create index questions_concept on public.questions (concept_id);

create table public.concept_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  concept_id uuid not null references public.concepts (id) on delete cascade,
  state text not null default 'new' check (state in ('new', 'learning', 'known')),
  correct int not null default 0,
  wrong int not null default 0,
  last_seen_at timestamptz,
  primary key (user_id, concept_id)
);

create table public.daily_plans (
  user_id uuid not null references auth.users (id) on delete cascade,
  study_date date not null,
  condition smallint not null check (condition between 0 and 4),
  minutes smallint not null check (minutes between 5 and 180),
  stones jsonb not null default '[]'::jsonb check (jsonb_typeof(stones) = 'array' and pg_column_size(stones) < 65536),
  created_at timestamptz not null default now(),
  primary key (user_id, study_date)
);

alter table public.questions enable row level security;
alter table public.concept_progress enable row level security;
alter table public.daily_plans enable row level security;
revoke all on public.questions, public.concept_progress, public.daily_plans from anon, authenticated;
grant select, insert, update, delete on public.questions, public.concept_progress, public.daily_plans to authenticated;

create policy "questions: see with its concept" on public.questions for select to authenticated
  using (public.is_approved() and public.can_see_concept(concept_id));
-- Anyone who can see a concept may add its questions (so a shared textbook gets questions even if its
-- uploader never opens the app); changing or deleting stays with the material's owner.
create policy "questions: add for visible concepts" on public.questions for insert to authenticated
  with check (public.is_approved() and public.can_see_concept(concept_id));
create policy "questions: change own material's" on public.questions for update to authenticated
  using (public.is_approved() and public.owns_concept(concept_id))
  with check (public.is_approved() and public.owns_concept(concept_id));
create policy "questions: delete own material's" on public.questions for delete to authenticated
  using (public.is_approved() and public.owns_concept(concept_id));

-- Who is generating questions for which concept right now (so two friends don't do the same one).
create table public.generation_claims (
  concept_id uuid primary key references public.concepts (id) on delete cascade,
  claimed_by uuid not null references auth.users (id) on delete cascade,
  claimed_at timestamptz not null default now()
);
alter table public.generation_claims enable row level security;
revoke all on public.generation_claims from anon, authenticated;

-- Claim up to 3 visible concepts that have no questions and no fresh claim (2 minutes). Returns the claimed ids.
create function public.claim_concepts(ids uuid[])
returns uuid[] language plpgsql security definer set search_path = '' as $$
declare got uuid[] := '{}'; c uuid;
begin
  if not public.is_approved() then return got; end if;
  foreach c in array ids[1:3] loop
    continue when not public.can_see_concept(c);
    continue when exists (select 1 from public.questions q where q.concept_id = c);
    insert into public.generation_claims (concept_id, claimed_by) values (c, (select auth.uid()))
      on conflict (concept_id) do update set claimed_by = excluded.claimed_by, claimed_at = now()
      where public.generation_claims.claimed_at < now() - interval '2 minutes';
    if found then got := got || c; end if;
  end loop;
  return got;
end;
$$;
revoke all on function public.claim_concepts(uuid[]) from public, anon;
grant execute on function public.claim_concepts(uuid[]) to authenticated;

create policy "progress: own" on public.concept_progress for all to authenticated
  using (public.is_approved() and user_id = (select auth.uid()))
  with check (public.is_approved() and user_id = (select auth.uid()) and public.can_see_concept(concept_id));

create policy "plans: own" on public.daily_plans for all to authenticated
  using (public.is_approved() and user_id = (select auth.uid()))
  with check (public.is_approved() and user_id = (select auth.uid()));
