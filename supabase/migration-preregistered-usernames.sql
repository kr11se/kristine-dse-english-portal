-- Pre-registered student usernames: student types the exact username and the
-- account links instantly to that student record. Run once in SQL Editor.

alter table public.students add column if not exists username text
  check (username is null or username ~ '^[a-z0-9][a-z0-9._-]{2,23}$');

create unique index if not exists students_username_unique_idx
  on public.students(username) where username is not null;

create or replace function public.claim_preregistered_username(p_username text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  claimed_id uuid;
begin
  if auth.uid() is null then
    return false;
  end if;

  -- Already linked: nothing to do.
  if exists (select 1 from public.students where profile_id = auth.uid()) then
    return true;
  end if;

  update public.students
  set profile_id = auth.uid()
  where username = lower(trim(p_username))
    and profile_id is null
    and active = true
  returning id into claimed_id;

  return claimed_id is not null;
end;
$$;

revoke all on function public.claim_preregistered_username(text) from public, anon;
grant execute on function public.claim_preregistered_username(text) to authenticated;

select column_name, is_nullable
from information_schema.columns
where table_schema = 'public' and table_name = 'students' and column_name = 'username';
