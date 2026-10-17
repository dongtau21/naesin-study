-- 경성을 명문고로 · profiles: one row per Google account, created on sign-up.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text,
  school text,
  grade smallint check (grade in (1, 2, 3)),
  status text not null default 'pending' check (status in ('pending', 'approved', 'paused')),
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Users read only their own row.
create policy "profiles: read own" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);

-- Users update only their own row; the column grants below limit which columns.
create policy "profiles: update own" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- Only school and grade are writable by the user. status / is_admin are set by the admin (service role).
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (school, grade) on public.profiles to authenticated;

-- Create the profile row when a Google account signs up.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Accounts created before this migration get their row too.
insert into public.profiles (id, name)
select id, coalesce(raw_user_meta_data ->> 'full_name', raw_user_meta_data ->> 'name') from auth.users
on conflict (id) do nothing;
