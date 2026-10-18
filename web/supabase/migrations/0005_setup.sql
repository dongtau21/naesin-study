-- First-run setup: AI key, daily schedule, current exam and its subjects.
-- Every table: only your own rows, and only once approved.

alter table public.profiles add column privacy_ack_at timestamptz;
grant update (privacy_ack_at) on public.profiles to authenticated;

create table public.ai_keys (
  user_id uuid primary key references auth.users (id) on delete cascade,
  ciphertext text not null,
  iv text not null,
  tag text not null,
  last4 text not null check (char_length(last4) = 4),
  verified_at timestamptz not null default now()
);

create table public.schedules (
  user_id uuid primary key references auth.users (id) on delete cascade,
  raw text not null check (char_length(raw) <= 2000),
  slots jsonb not null default '[]'::jsonb check (jsonb_typeof(slots) = 'array' and pg_column_size(slots) < 16384),
  updated_at timestamptz not null default now()
);

create table public.exams (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  name text not null check (name in ('1학기 중간고사', '1학기 기말고사', '2학기 중간고사', '2학기 기말고사')),
  exam_date date not null,
  created_at timestamptz not null default now()
);

create table public.exam_subjects (
  exam_id uuid not null references public.exams (id) on delete cascade,
  subject text not null check (subject in ('english', 'korean_history', 'social', 'science')),
  range_text text check (char_length(range_text) <= 500),
  primary key (exam_id, subject)
);

alter table public.ai_keys enable row level security;
alter table public.schedules enable row level security;
alter table public.exams enable row level security;
alter table public.exam_subjects enable row level security;

revoke all on public.ai_keys, public.schedules, public.exams, public.exam_subjects from anon, authenticated;
grant select, insert, update, delete on public.ai_keys, public.schedules, public.exams, public.exam_subjects to authenticated;

create policy "ai_keys: own, approved" on public.ai_keys for all to authenticated
  using ((select auth.uid()) = user_id and public.is_approved())
  with check ((select auth.uid()) = user_id and public.is_approved());

create policy "schedules: own, approved" on public.schedules for all to authenticated
  using ((select auth.uid()) = user_id and public.is_approved())
  with check ((select auth.uid()) = user_id and public.is_approved());

create policy "exams: own, approved" on public.exams for all to authenticated
  using ((select auth.uid()) = user_id and public.is_approved())
  with check ((select auth.uid()) = user_id and public.is_approved());

create policy "exam_subjects: own exam, approved" on public.exam_subjects for all to authenticated
  using (public.is_approved() and exists (select 1 from public.exams e where e.id = exam_id and e.user_id = (select auth.uid())))
  with check (public.is_approved() and exists (select 1 from public.exams e where e.id = exam_id and e.user_id = (select auth.uid())));
