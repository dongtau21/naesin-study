-- Materials (textbook PDFs, past exams, notices = shared with the school/grade group; notes, workbooks = private),
-- what AI read from them, and the private-file storage bucket.

-- ── Groups ───────────────────────────────────────────────────────────────────
create table public.groups (
  id uuid primary key default gen_random_uuid(),
  school_key text not null,
  grade smallint not null check (grade in (1, 2, 3)),
  created_at timestamptz not null default now(),
  unique (school_key, grade)
);
alter table public.groups enable row level security;
revoke all on public.groups from anon, authenticated;

-- "경성 고등학교", "경성고등학교" and "경성고" are the same school.
create function public.school_key(school text)
returns text language sql immutable set search_path = '' as $$
  select regexp_replace(regexp_replace(coalesce(school, ''), '\s+', '', 'g'), '고등학교$', '고');
$$;

-- The caller's group, worked out from their current school and grade every time (read-only; for RLS).
-- Nobody has to "join": a friend who never uploaded anything still sees the group's shared materials,
-- and changing school or grade moves you to the right group immediately.
create function public.my_group_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select g.id
  from public.profiles p
  join public.groups g on g.school_key = public.school_key(p.school) and g.grade = p.grade
  where p.id = (select auth.uid()) and p.status = 'approved';
$$;

-- Find or create the caller's group (used when sharing something for the first time).
create function public.ensure_my_group()
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles%rowtype;
  g uuid;
begin
  select * into me from public.profiles where id = (select auth.uid());
  if me.id is null or me.status <> 'approved' or me.school is null or me.grade is null then
    return null;
  end if;
  insert into public.groups (school_key, grade) values (public.school_key(me.school), me.grade)
    on conflict (school_key, grade) do update set school_key = excluded.school_key
    returning id into g;
  return g;
end;
$$;

revoke all on function public.my_group_id(), public.ensure_my_group() from public, anon;
grant execute on function public.my_group_id(), public.ensure_my_group() to authenticated;

-- ── Materials ────────────────────────────────────────────────────────────────
create table public.materials (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  group_id uuid references public.groups (id),
  kind text not null check (kind in ('textbook', 'past_exam', 'notice', 'notes', 'workbook')),
  subject text check (subject in ('english', 'korean_history', 'social', 'science')),
  title text not null check (char_length(title) between 1 and 60),
  mime text not null check (mime in ('application/pdf', 'image/jpeg')),
  file_count int not null check (file_count between 1 and 20),
  bytes bigint not null check (bytes > 0 and bytes <= 52428800),
  range_from int check (range_from >= 1),
  range_to int check (range_to >= range_from),
  status text not null default 'uploading' check (status in ('uploading', 'ready', 'reading', 'done', 'failed')),
  progress int not null default 0,
  total int not null default 0,
  -- PDFs: real page count, and how many 10-page pieces were cut from the range (stored as c{k}.pdf)
  page_count int,
  chunk_count int not null default 0,
  claimed_at timestamptz,
  created_at timestamptz not null default now(),
  -- shared kinds always belong to a group; private kinds never do
  check ((kind in ('notes', 'workbook') and group_id is null) or (kind in ('textbook', 'past_exam', 'notice') and group_id is not null))
);
create index materials_owner on public.materials (owner_id);
create index materials_group on public.materials (group_id);

-- Things that couldn't be read (a blurry photo, a missing page): retake just these.
create table public.material_issues (
  material_id uuid not null references public.materials (id) on delete cascade,
  item int not null check (item >= 1),
  reason text not null check (char_length(reason) <= 200),
  primary key (material_id, item)
);

-- Concepts AI found, each with its evidence (page or photo number).
create table public.concepts (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references public.materials (id) on delete cascade,
  subject text check (subject in ('english', 'korean_history', 'social', 'science')),
  name text not null check (char_length(name) between 1 and 80),
  summary text not null check (char_length(summary) <= 600),
  evidence text not null check (char_length(evidence) between 1 and 120),
  page int,
  photo int,
  created_at timestamptz not null default now(),
  check (page is not null or photo is not null)
);
create index concepts_material on public.concepts (material_id);

-- Past-exam trend analysis (numbers shown on the analysis screen).
create table public.exam_trends (
  material_id uuid primary key references public.materials (id) on delete cascade,
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 16384)
);

-- "오늘 어려웠던 거 있어요?" — private answers, used when planning the path.
create table public.class_notes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  material_id uuid references public.materials (id) on delete set null,
  question text not null check (char_length(question) <= 300),
  answer text not null check (char_length(answer) between 1 and 1000),
  created_at timestamptz not null default now()
);

-- ── RLS ──────────────────────────────────────────────────────────────────────
alter table public.materials enable row level security;
alter table public.material_issues enable row level security;
alter table public.concepts enable row level security;
alter table public.exam_trends enable row level security;
alter table public.class_notes enable row level security;

revoke all on public.materials, public.material_issues, public.concepts, public.exam_trends, public.class_notes from anon, authenticated;
grant select, insert, update, delete on public.materials, public.material_issues, public.concepts, public.exam_trends, public.class_notes to authenticated;

-- Can the caller see this material? (own, or shared with their group)
create function public.can_see_material(m uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_approved() and exists (
    select 1 from public.materials x
    where x.id = m and (x.owner_id = (select auth.uid()) or (x.group_id is not null and x.group_id = public.my_group_id()))
  );
$$;
create function public.owns_material(m uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_approved() and exists (select 1 from public.materials x where x.id = m and x.owner_id = (select auth.uid()));
$$;
revoke all on function public.can_see_material(uuid), public.owns_material(uuid) from public, anon;
grant execute on function public.can_see_material(uuid), public.owns_material(uuid) to authenticated;

create policy "materials: see own or group" on public.materials for select to authenticated
  using (public.is_approved() and (owner_id = (select auth.uid()) or (group_id is not null and group_id = public.my_group_id())));
create policy "materials: add own" on public.materials for insert to authenticated
  with check (public.is_approved() and owner_id = (select auth.uid()) and (group_id is null or group_id = public.my_group_id()));
create policy "materials: change own" on public.materials for update to authenticated
  using (public.is_approved() and owner_id = (select auth.uid()))
  with check (public.is_approved() and owner_id = (select auth.uid()) and (group_id is null or group_id = public.my_group_id()));
create policy "materials: delete own" on public.materials for delete to authenticated
  using (public.is_approved() and owner_id = (select auth.uid()));

create policy "issues: see" on public.material_issues for select to authenticated using (public.can_see_material(material_id));
create policy "issues: write own" on public.material_issues for all to authenticated
  using (public.owns_material(material_id)) with check (public.owns_material(material_id));

create policy "concepts: see" on public.concepts for select to authenticated using (public.can_see_material(material_id));
create policy "concepts: write own" on public.concepts for all to authenticated
  using (public.owns_material(material_id)) with check (public.owns_material(material_id));

create policy "trends: see" on public.exam_trends for select to authenticated using (public.can_see_material(material_id));
create policy "trends: write own" on public.exam_trends for all to authenticated
  using (public.owns_material(material_id)) with check (public.owns_material(material_id));

create policy "class_notes: own" on public.class_notes for all to authenticated
  using (public.is_approved() and owner_id = (select auth.uid()))
  with check (public.is_approved() and owner_id = (select auth.uid()));

-- ── Storage ──────────────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('materials', 'materials', false, 52428800, array['application/pdf', 'image/jpeg'])
on conflict (id) do nothing;

-- Path: u/{owner_id}/{material_id}/{n}.{ext}  (PDF pieces: c{k}.pdf in the same folder)
-- The uuid check runs first so a malformed path can never make the cast fail.
create function public.material_from_path(name text)
returns uuid language sql immutable set search_path = '' as $$
  select case when (storage.foldername(name))[3] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then ((storage.foldername(name))[3])::uuid end;
$$;

create policy "materials files: upload to own folder" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'materials' and public.is_approved()
    and (storage.foldername(name))[1] = 'u' and (storage.foldername(name))[2] = (select auth.uid())::text
    and public.owns_material(public.material_from_path(name))
  );
-- Retaking a blurry photo overwrites n.jpg (upsert), which needs UPDATE as well.
create policy "materials files: replace own" on storage.objects for update to authenticated
  using (
    bucket_id = 'materials' and (storage.foldername(name))[1] = 'u' and (storage.foldername(name))[2] = (select auth.uid())::text
    and public.owns_material(public.material_from_path(name))
  )
  with check (
    bucket_id = 'materials' and (storage.foldername(name))[1] = 'u' and (storage.foldername(name))[2] = (select auth.uid())::text
    and public.owns_material(public.material_from_path(name))
  );
create policy "materials files: read own or group" on storage.objects for select to authenticated
  using (
    bucket_id = 'materials' and (storage.foldername(name))[1] = 'u'
    and public.can_see_material(public.material_from_path(name))
  );
create policy "materials files: delete own" on storage.objects for delete to authenticated
  using (
    bucket_id = 'materials' and (storage.foldername(name))[1] = 'u' and (storage.foldername(name))[2] = (select auth.uid())::text
  );
