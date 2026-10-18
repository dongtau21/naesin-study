-- 개념 설명 카드: made once per concept by the free AI (from the textbook text), then shared by everyone who can see
-- the concept. The first card saved wins, so friends never overwrite each other. Safe to re-run.
alter table public.concepts add column if not exists lesson jsonb check (lesson is null or pg_column_size(lesson) < 8192);

create or replace function public.save_concept_lesson(cid uuid, body jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.can_see_concept(cid) then
    return false;
  end if;
  update public.concepts set lesson = body where id = cid and lesson is null;
  return found;
end;
$$;
revoke all on function public.save_concept_lesson(uuid, jsonb) from public, anon;
grant execute on function public.save_concept_lesson(uuid, jsonb) to authenticated;
