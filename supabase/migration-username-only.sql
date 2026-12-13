-- Username-only access with teacher approval per device.
-- Run once in Supabase SQL Editor after enabling Anonymous sign-ins.

alter table public.profiles add column if not exists username text
  check (username is null or username ~ '^[a-z0-9][a-z0-9._-]{2,23}$');
alter table public.profiles alter column email drop not null;
alter table public.students alter column email drop not null;

create index if not exists profiles_username_idx on public.profiles(username);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, username, display_name, role)
  values (
    new.id,
    nullif(lower(new.email), ''),
    nullif(lower(new.raw_user_meta_data ->> 'username'), ''),
    coalesce(
      nullif(new.raw_user_meta_data ->> 'display_name', ''),
      nullif(new.raw_user_meta_data ->> 'username', ''),
      split_part(coalesce(new.email, ''), '@', 1)
    ),
    case
      when new.email is not null
       and exists (select 1 from public.teacher_emails where email = lower(new.email))
      then 'teacher'
      else 'student'
    end
  )
  on conflict (id) do nothing;

  if new.email is not null then
    update public.students
    set profile_id = new.id
    where lower(email) = lower(new.email)
      and profile_id is null;
  end if;

  return new;
end;
$$;

select column_name, is_nullable
from information_schema.columns
where table_schema = 'public'
  and ((table_name = 'profiles' and column_name in ('email', 'username'))
    or (table_name = 'students' and column_name = 'email'))
order by table_name, column_name;
