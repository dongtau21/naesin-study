-- AI 선생님: the chat with your buddy, and "쌤이 이거 나온대" marks on concepts (they come earlier and harder
-- in your plan). Both are yours only. Safe to re-run.

create table if not exists public.emphasis (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  concept_id uuid not null references public.concepts (id) on delete cascade,
  reason text not null default '' check (char_length(reason) <= 200),
  created_at timestamptz not null default now(),
  primary key (user_id, concept_id)
);
alter table public.emphasis enable row level security;
revoke all on public.emphasis from anon, authenticated;
grant select, insert, update, delete on public.emphasis to authenticated;
drop policy if exists "emphasis: own" on public.emphasis;
create policy "emphasis: own" on public.emphasis for all to authenticated
  using (public.is_approved() and user_id = (select auth.uid()))
  with check (public.is_approved() and user_id = (select auth.uid()) and public.can_see_concept(concept_id));

create table if not exists public.teacher_messages (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  role text not null check (role in ('me', 'buddy')),
  body text not null check (char_length(body) between 1 and 2000),
  material_id uuid references public.materials (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists teacher_messages_user on public.teacher_messages (user_id, id desc);
alter table public.teacher_messages enable row level security;
revoke all on public.teacher_messages from anon, authenticated;
grant select, insert, delete on public.teacher_messages to authenticated;
drop policy if exists "teacher_messages: own" on public.teacher_messages;
create policy "teacher_messages: own" on public.teacher_messages for all to authenticated
  using (public.is_approved() and user_id = (select auth.uid()))
  with check (public.is_approved() and user_id = (select auth.uid()));
