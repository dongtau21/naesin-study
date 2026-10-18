-- 친구 승인: the admin approves (or pauses) accounts from the app instead of the SQL editor. Safe to re-run.
-- Only an is_admin account can list or change anyone; the functions run as the owner but check the caller first.

-- The first approved account (the person who set the app up) becomes admin if nobody is yet.
update public.profiles set is_admin = true
where id = (select id from public.profiles where status = 'approved' order by created_at limit 1)
  and not exists (select 1 from public.profiles where is_admin);

create or replace function public.am_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select is_admin from public.profiles where id = (select auth.uid())), false);
$$;
revoke all on function public.am_admin() from public, anon;
grant execute on function public.am_admin() to authenticated;

-- Everyone but me, newest first; empty for non-admins.
create or replace function public.list_people()
returns table (id uuid, name text, email text, school text, grade smallint, status text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.name, u.email::text, p.school, p.grade, p.status, p.created_at
  from public.profiles p
  join auth.users u on u.id = p.id
  where public.am_admin() and p.id <> (select auth.uid())
  order by (p.status = 'pending') desc, p.created_at desc
  limit 200;
$$;
revoke all on function public.list_people() from public, anon;
grant execute on function public.list_people() to authenticated;

-- approve / pause / back to waiting. Never on yourself (you can't lock yourself out).
create or replace function public.set_person_status(target uuid, new_status text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.am_admin() or target = (select auth.uid()) or new_status not in ('approved', 'paused', 'pending') then
    return false;
  end if;
  update public.profiles set status = new_status where id = target;
  return found;
end;
$$;
revoke all on function public.set_person_status(uuid, text) from public, anon;
grant execute on function public.set_person_status(uuid, text) to authenticated;

-- "경성고 2학년이군요! 이 친구들과 함께해요": names of the approved people in my school/grade group (not me).
-- Only for approved callers, so typing a school before approval reveals nobody.
create or replace function public.my_group_members()
returns table (name text, joined_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(o.name, '이름 없음'), o.created_at
  from public.profiles me
  join public.profiles o
    on public.school_key(o.school) = public.school_key(me.school) and o.grade = me.grade and o.id <> me.id and o.status = 'approved'
  where me.id = (select auth.uid()) and me.status = 'approved'
  order by o.created_at
  limit 50;
$$;
revoke all on function public.my_group_members() from public, anon;
grant execute on function public.my_group_members() to authenticated;
