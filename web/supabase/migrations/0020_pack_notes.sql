-- 내 자료: what a student adds onto a unit of the 돌다리 (필기 사진·메모). The AI reads it once and writes
-- 핵심 정리 + 문제; both show up inside that unit's stones. Owner only. Safe to re-run.
create table if not exists public.pack_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  pack_id text not null check (char_length(pack_id) between 1 and 80),
  text text not null check (char_length(text) between 1 and 6000),
  points jsonb not null default '[]' check (jsonb_typeof(points) = 'array' and pg_column_size(points) < 16384),
  questions jsonb not null default '[]' check (jsonb_typeof(questions) = 'array' and pg_column_size(questions) < 32768),
  created_at timestamptz not null default now()
);
create index if not exists pack_notes_user_pack on public.pack_notes (user_id, pack_id);
alter table public.pack_notes enable row level security;
revoke all on public.pack_notes from anon, authenticated;
grant select, insert, delete on public.pack_notes to authenticated;

drop policy if exists "pack_notes: own" on public.pack_notes;
create policy "pack_notes: own" on public.pack_notes for all to authenticated
  using (public.is_approved() and user_id = (select auth.uid()))
  with check (public.is_approved() and user_id = (select auth.uid()));
