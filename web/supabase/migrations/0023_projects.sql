-- 내 돌다리: AI 어시스턴트가 만들어 주는 나만의 돌다리. Safe to re-run.
--   cram = 벼락치기 (올린 파일·사진 + "내일까지 토씨 하나 안 틀리고" 같은 요구 → 원문 암기 돌다리)
--   mix  = 이미 있는 팩 문제를 골라 묶은 것 ("오늘은 어려운 문제 많이", "오답만 모아서")
-- pack = 공부 팩과 같은 모양(web/src/lib/packs.ts)이라 같은 공부 화면으로 푼다. Owner only.
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  kind text not null check (kind in ('cram', 'mix')),
  deadline date,
  pack jsonb not null check (jsonb_typeof(pack) = 'object' and pg_column_size(pack) < 524288),
  created_at timestamptz not null default now()
);
create index if not exists projects_user on public.projects (user_id, created_at desc);
alter table public.projects enable row level security;
revoke all on public.projects from anon, authenticated;
grant select, insert, delete on public.projects to authenticated;

drop policy if exists "projects: own" on public.projects;
create policy "projects: own" on public.projects for all to authenticated
  using (public.is_approved() and user_id = (select auth.uid()))
  with check (public.is_approved() and user_id = (select auth.uid()));

-- 내 자료가 들어갈 단계: AI가 "실전 3단계에 넣어 줘"처럼 고를 수 있게 (기본은 이해 확인)
alter table public.pack_notes add column if not exists stage text not null default 'checks';
alter table public.pack_notes drop constraint if exists pack_notes_stage_check;
alter table public.pack_notes add constraint pack_notes_stage_check check (stage in ('checks', 'practice1', 'practice2', 'practice3', 'deep'));
