-- Every answer given in a lesson (오답 노트, review cards and stats build on this), and "이 문제 이상해요" reports.
-- Safe to re-run.

create table if not exists public.answers (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  concept_id uuid not null references public.concepts (id) on delete cascade,
  study_date date not null,
  stone_id text not null check (char_length(stone_id) between 1 and 80),
  correct boolean not null,
  given jsonb check (given is null or pg_column_size(given) < 4096),
  score smallint check (score between 0 and 40),           -- essay: points earned
  ms int not null check (ms between 0 and 3600000),        -- hidden timer
  created_at timestamptz not null default now()
);
create index if not exists answers_user_day on public.answers (user_id, study_date);
create index if not exists answers_user_concept on public.answers (user_id, concept_id);
alter table public.answers enable row level security;
revoke all on public.answers from anon, authenticated;
grant select, insert on public.answers to authenticated;

drop policy if exists "answers: see own" on public.answers;
create policy "answers: see own" on public.answers for select to authenticated
  using (public.is_approved() and user_id = (select auth.uid()));
drop policy if exists "answers: add own" on public.answers;
create policy "answers: add own" on public.answers for insert to authenticated
  with check (public.is_approved() and user_id = (select auth.uid()) and public.can_see_concept(concept_id));

create table if not exists public.question_reports (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  reason text not null check (reason in ('wrong_answer', 'unclear', 'not_in_range', 'typo', 'other')),
  note text check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  unique (user_id, question_id)
);
alter table public.question_reports enable row level security;
revoke all on public.question_reports from anon, authenticated;
grant select, insert on public.question_reports to authenticated;

drop policy if exists "reports: add own" on public.question_reports;
create policy "reports: add own" on public.question_reports for insert to authenticated
  with check (public.is_approved() and user_id = (select auth.uid()));
drop policy if exists "reports: see own or admin" on public.question_reports;
create policy "reports: see own or admin" on public.question_reports for select to authenticated
  using (user_id = (select auth.uid()) or coalesce((select p.is_admin from public.profiles p where p.id = (select auth.uid())), false));
