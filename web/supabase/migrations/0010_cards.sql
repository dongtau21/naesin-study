-- Review cards (one per concept per person), spaced repetition. Safe to re-run.
-- A card appears once a concept has been studied in a stone; 알아 pushes it further out, 몰라 brings it back tomorrow.

create table if not exists public.cards (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  concept_id uuid not null references public.concepts (id) on delete cascade,
  due date not null,
  interval_days smallint not null default 1 check (interval_days between 1 and 365),
  reps int not null default 0,
  lapses int not null default 0,
  stuck boolean not null default false,          -- 막힘 카드: wrong twice / asked the AI teacher
  last_reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (user_id, concept_id)
);
create index if not exists cards_due on public.cards (user_id, due);
alter table public.cards enable row level security;
revoke all on public.cards from anon, authenticated;
grant select, insert, update, delete on public.cards to authenticated;

drop policy if exists "cards: own" on public.cards;
create policy "cards: own" on public.cards for all to authenticated
  using (public.is_approved() and user_id = (select auth.uid()))
  with check (public.is_approved() and user_id = (select auth.uid()) and public.can_see_concept(concept_id));
