-- 관리자 패널: how each friend is doing and how every material is coming along. Admins only (empty otherwise).
-- Counts only; no answers, chats or keys leave these functions. Safe to re-run.

create or replace function public.admin_activity()
returns table (
  id uuid, name text, status text, joined_at timestamptz,
  has_key boolean, key_shared boolean,
  materials int, answers_7d int, minutes_7d int, correct_7d int, last_study date
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, coalesce(p.name, '이름 없음'), p.status, p.created_at,
    k.user_id is not null, coalesce(k.shared, false),
    (select count(*)::int from public.materials m where m.owner_id = p.id),
    coalesce(a.n, 0), coalesce(a.minutes, 0), coalesce(a.correct, 0),
    (select max(x.study_date) from public.answers x where x.user_id = p.id)
  from public.profiles p
  left join public.ai_keys k on k.user_id = p.id
  left join lateral (
    select count(*)::int as n, (sum(ms) / 60000)::int as minutes, count(*) filter (where correct)::int as correct
    from public.answers x where x.user_id = p.id and x.study_date >= current_date - 6
  ) a on true
  where public.am_admin()
  order by coalesce(a.n, 0) desc, p.created_at
  limit 200;
$$;
revoke all on function public.admin_activity() from public, anon;
grant execute on function public.admin_activity() to authenticated;

create or replace function public.admin_materials()
returns table (
  id uuid, title text, owner_name text, kind text, subject text, status text,
  progress int, total int, concepts int, questions int, created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, m.title, coalesce(p.name, '이름 없음'), m.kind, m.subject, m.status,
    m.progress, m.total,
    (select count(*)::int from public.concepts c where c.material_id = m.id),
    (select count(*)::int from public.questions q join public.concepts c on c.id = q.concept_id where c.material_id = m.id),
    m.created_at
  from public.materials m
  left join public.profiles p on p.id = m.owner_id
  where public.am_admin()
  order by m.created_at desc
  limit 200;
$$;
revoke all on function public.admin_materials() from public, anon;
grant execute on function public.admin_materials() to authenticated;
