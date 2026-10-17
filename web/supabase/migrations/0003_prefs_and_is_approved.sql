-- Settings that follow the account across iPhone and iPad, e.g. {"sound": false}.
alter table public.profiles add column prefs jsonb not null default '{}'::jsonb;
grant update (prefs) on public.profiles to authenticated;

-- For every future table's RLS: only approved accounts may read or write study data.
create function public.is_approved()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select status = 'approved' from public.profiles where id = (select auth.uid())), false);
$$;

revoke all on function public.is_approved() from public, anon;
grant execute on function public.is_approved() to authenticated;
