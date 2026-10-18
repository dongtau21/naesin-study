-- Group work (reading shared materials, making their questions) may use the Gemini keys of friends who said yes.
-- Keys stay encrypted: this returns ciphertext only, which just the server (AI_KEY_SECRET) can open.
-- Same group = approved, same school and grade (as my_group_members). Safe to re-run.
alter table public.ai_keys add column if not exists shared boolean not null default false;

create or replace function public.group_ai_keys()
returns table (ciphertext text, iv text, tag text)
language sql
stable
security definer
set search_path = ''
as $$
  select k.ciphertext, k.iv, k.tag
  from public.profiles me
  join public.profiles o
    on public.school_key(o.school) = public.school_key(me.school) and o.grade = me.grade and o.id <> me.id and o.status = 'approved'
  join public.ai_keys k on k.user_id = o.id and k.shared
  where me.id = (select auth.uid()) and me.status = 'approved'
  limit 50;
$$;
revoke all on function public.group_ai_keys() from public, anon;
grant execute on function public.group_ai_keys() to authenticated;
