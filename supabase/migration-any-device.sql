-- Username works on any device: each login adds an account link.
create table if not exists public.student_accounts (
  student_id uuid not null references public.students(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (student_id, profile_id)
);
alter table public.student_accounts enable row level security;
grant select, insert, update, delete on public.student_accounts to authenticated;
drop policy if exists "teacher manages student accounts" on public.student_accounts;
create policy "teacher manages student accounts" on public.student_accounts
  for all to authenticated using (public.is_teacher()) with check (public.is_teacher());
drop policy if exists "student reads own account links" on public.student_accounts;
create policy "student reads own account links" on public.student_accounts
  for select to authenticated using (profile_id = auth.uid());

create or replace function public.current_student_id()
returns uuid language sql stable security definer set search_path = public as $$
  select s.id from public.students s
  where s.active = true
    and (s.profile_id = auth.uid()
      or exists (select 1 from public.student_accounts sa
                 where sa.student_id = s.id and sa.profile_id = auth.uid()))
  limit 1
$$;

create or replace function public.claim_preregistered_username(p_username text)
returns boolean language plpgsql security definer set search_path = public as $$
declare target_id uuid;
begin
  if auth.uid() is null then return false; end if;
  select id into target_id from public.students
  where username = lower(trim(p_username)) and active = true;
  if target_id is null then return false; end if;
  insert into public.student_accounts (student_id, profile_id)
  values (target_id, auth.uid()) on conflict do nothing;
  update public.students set profile_id = auth.uid()
  where id = target_id and profile_id is null;
  return true;
end;
$$;
revoke all on function public.claim_preregistered_username(text) from public, anon;
grant execute on function public.claim_preregistered_username(text) to authenticated;
