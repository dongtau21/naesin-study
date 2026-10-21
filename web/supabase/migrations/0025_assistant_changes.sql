-- AI 어시스턴트가 바꾼 것 기록: 채팅의 "바꾼 것 카드", "오늘 AI가 바꾼 것 n개", 되돌리기. Safe to re-run.
--   kind = add(새로 넣음) · redo(다시 하기) · done(끝냄) · hide(범위에서 뺌) · show(다시 보임) · plan(분량) · note(자료 넣음)
--   undo = 되돌릴 때 할 일 (lib/server/changes.ts의 Undo). 되돌리면 undone = true. Owner only.
create table if not exists public.assistant_changes (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  study_date date not null,
  kind text not null check (kind in ('add', 'redo', 'done', 'hide', 'show', 'plan', 'note')),
  label text not null check (char_length(label) between 1 and 200),
  href text check (href is null or char_length(href) <= 300),
  undo jsonb check (undo is null or pg_column_size(undo) < 262144),
  undone boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists assistant_changes_user_day on public.assistant_changes (user_id, study_date);
alter table public.assistant_changes enable row level security;
revoke all on public.assistant_changes from anon, authenticated;
grant select, insert, update on public.assistant_changes to authenticated;

drop policy if exists "assistant_changes: own" on public.assistant_changes;
create policy "assistant_changes: own" on public.assistant_changes for all to authenticated
  using (public.is_approved() and user_id = (select auth.uid()))
  with check (public.is_approved() and user_id = (select auth.uid()));
