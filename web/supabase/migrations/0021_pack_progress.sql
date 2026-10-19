-- 공부 진도: where each student is in each pack (the 돌다리). Kept on the server so 폰·아이패드 share it and
-- clearing the browser loses nothing. One row per (student, pack); the app writes the whole progress blob.
-- Owner only. Safe to re-run.
create table if not exists public.pack_progress (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  pack_id text not null check (char_length(pack_id) between 1 and 80),
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 65536),
  updated_at timestamptz not null default now(),
  primary key (user_id, pack_id)
);
alter table public.pack_progress enable row level security;
revoke all on public.pack_progress from anon, authenticated;
grant select, insert, update on public.pack_progress to authenticated;

drop policy if exists "pack_progress: own" on public.pack_progress;
create policy "pack_progress: own" on public.pack_progress for all to authenticated
  using (public.is_approved() and user_id = (select auth.uid()))
  with check (public.is_approved() and user_id = (select auth.uid()));
