-- 공부 팩 신고: "여기 범위 아니에요!" / "나 범위 빠졌어요!" / "내용이 틀렸어요" — the admin sees them in the 관리자 패널. Safe to re-run.
create table if not exists public.pack_reports (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  pack_id text not null check (char_length(pack_id) between 1 and 80),
  kind text not null check (kind in ('not_in_range', 'missing', 'wrong')),
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now()
);
alter table public.pack_reports enable row level security;
revoke all on public.pack_reports from anon, authenticated;
grant select, insert on public.pack_reports to authenticated;

drop policy if exists "pack_reports: add own" on public.pack_reports;
create policy "pack_reports: add own" on public.pack_reports for insert to authenticated
  with check (public.is_approved() and user_id = (select auth.uid()));
drop policy if exists "pack_reports: see own or admin" on public.pack_reports;
create policy "pack_reports: see own or admin" on public.pack_reports for select to authenticated
  using (user_id = (select auth.uid()) or public.am_admin());
