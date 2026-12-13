-- DSE English Student Portal
-- Run this entire file once in Supabase Dashboard > SQL Editor.
-- Then add the teacher's email (see the final section / README) BEFORE sharing the portal link.

create extension if not exists pgcrypto;

create table if not exists public.teacher_emails (
  email text primary key check (email = lower(email))
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique check (email is null or email = lower(email)),
  username text check (username is null or username ~ '^[a-z0-9][a-z0-9._-]{2,23}$'),
  display_name text,
  role text not null default 'student' check (role in ('teacher', 'student')),
  created_at timestamptz not null default now()
);

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique references public.profiles(id) on delete set null,
  display_name text not null,
  email text unique check (email is null or email = lower(email)),
  form_level text,
  target_grade text,
  meeting_url text,
  teacher_notes text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.lessons (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  title text not null default 'DSE English lesson',
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  meeting_url text,
  focus text,
  status text not null default 'scheduled' check (status in ('scheduled', 'completed', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create table if not exists public.resources (
  id uuid primary key default gen_random_uuid(),
  -- Null student_id means the note/resource is shared with every active student.
  student_id uuid references public.students(id) on delete cascade,
  title text not null,
  paper text,
  topic text,
  description text,
  external_url text,
  storage_path text,
  file_name text,
  published boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  lesson_id uuid references public.lessons(id) on delete set null,
  title text not null,
  score text,
  strengths text,
  corrections text,
  next_targets text,
  external_url text,
  storage_path text,
  file_name text,
  published boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.reschedule_requests (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  proposed_start timestamptz not null,
  reason text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  teacher_reply text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists lessons_student_start_idx on public.lessons(student_id, starts_at);
create index if not exists resources_student_created_idx on public.resources(student_id, created_at desc);
create index if not exists feedback_student_created_idx on public.feedback(student_id, created_at desc);
create index if not exists reschedule_student_created_idx on public.reschedule_requests(student_id, created_at desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists students_set_updated_at on public.students;
create trigger students_set_updated_at before update on public.students
for each row execute function public.set_updated_at();

drop trigger if exists lessons_set_updated_at on public.lessons;
create trigger lessons_set_updated_at before update on public.lessons
for each row execute function public.set_updated_at();

drop trigger if exists resources_set_updated_at on public.resources;
create trigger resources_set_updated_at before update on public.resources
for each row execute function public.set_updated_at();

drop trigger if exists feedback_set_updated_at on public.feedback;
create trigger feedback_set_updated_at before update on public.feedback
for each row execute function public.set_updated_at();

drop trigger if exists reschedule_set_updated_at on public.reschedule_requests;
create trigger reschedule_set_updated_at before update on public.reschedule_requests
for each row execute function public.set_updated_at();

create or replace function public.is_teacher()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'teacher'
  );
$$;

create or replace function public.current_student_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select id from public.students
  where profile_id = auth.uid() and active = true
  limit 1;
$$;

-- When a person first signs in, create their profile and link a pre-added student record by email.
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

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- If the student signs in before the teacher adds them, link them when the record is created/updated.
create or replace function public.link_student_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.profile_id is null then
    select id into new.profile_id
    from public.profiles
    where lower(email) = lower(new.email)
    limit 1;
  end if;
  return new;
end;
$$;

drop trigger if exists students_link_profile on public.students;
create trigger students_link_profile
before insert or update of email, profile_id on public.students
for each row execute function public.link_student_profile();

alter table public.teacher_emails enable row level security;
alter table public.profiles enable row level security;
alter table public.students enable row level security;
alter table public.lessons enable row level security;
alter table public.resources enable row level security;
alter table public.feedback enable row level security;
alter table public.reschedule_requests enable row level security;

revoke all on public.teacher_emails from anon, authenticated;
grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.students, public.lessons,
  public.resources, public.feedback, public.reschedule_requests to authenticated;
grant select, insert, update, delete on public.teacher_emails, public.profiles, public.students,
  public.lessons, public.resources, public.feedback, public.reschedule_requests to service_role;
grant execute on function public.is_teacher(), public.current_student_id() to authenticated;

-- Profiles: users can read their own; the teacher can read all.
drop policy if exists "profiles read own or teacher" on public.profiles;
create policy "profiles read own or teacher" on public.profiles
for select to authenticated
using (id = auth.uid() or public.is_teacher());

-- Students: teacher manages all; a student can read only their own record.
drop policy if exists "teacher manages students" on public.students;
create policy "teacher manages students" on public.students
for all to authenticated
using (public.is_teacher())
with check (public.is_teacher());

drop policy if exists "student reads own record" on public.students;
create policy "student reads own record" on public.students
for select to authenticated
using (id = public.current_student_id());

-- Lessons
drop policy if exists "teacher manages lessons" on public.lessons;
create policy "teacher manages lessons" on public.lessons
for all to authenticated
using (public.is_teacher())
with check (public.is_teacher());

drop policy if exists "student reads own lessons" on public.lessons;
create policy "student reads own lessons" on public.lessons
for select to authenticated
using (student_id = public.current_student_id());

-- Notes/resources: individual or shared, published only for students.
drop policy if exists "teacher manages resources" on public.resources;
create policy "teacher manages resources" on public.resources
for all to authenticated
using (public.is_teacher())
with check (public.is_teacher());

drop policy if exists "student reads own or shared resources" on public.resources;
create policy "student reads own or shared resources" on public.resources
for select to authenticated
using (
  published = true
  and public.current_student_id() is not null
  and (student_id is null or student_id = public.current_student_id())
);

-- Feedback
drop policy if exists "teacher manages feedback" on public.feedback;
create policy "teacher manages feedback" on public.feedback
for all to authenticated
using (public.is_teacher())
with check (public.is_teacher());

drop policy if exists "student reads own feedback" on public.feedback;
create policy "student reads own feedback" on public.feedback
for select to authenticated
using (published = true and student_id = public.current_student_id());

-- Reschedule requests
drop policy if exists "teacher manages reschedule requests" on public.reschedule_requests;
create policy "teacher manages reschedule requests" on public.reschedule_requests
for all to authenticated
using (public.is_teacher())
with check (public.is_teacher());

drop policy if exists "student reads own reschedule requests" on public.reschedule_requests;
create policy "student reads own reschedule requests" on public.reschedule_requests
for select to authenticated
using (student_id = public.current_student_id());

drop policy if exists "student creates own reschedule requests" on public.reschedule_requests;
create policy "student creates own reschedule requests" on public.reschedule_requests
for insert to authenticated
with check (
  status = 'pending'
  and student_id = public.current_student_id()
  and exists (
    select 1 from public.lessons
    where lessons.id = reschedule_requests.lesson_id
      and lessons.student_id = public.current_student_id()
      and lessons.status = 'scheduled'
  )
);

-- Private file storage. Individual files live under students/<student_id>/...
-- Shared class notes live under shared/...
insert into storage.buckets (id, name, public, file_size_limit)
values ('student-files', 'student-files', false, 20971520)
on conflict (id) do update
set public = false, file_size_limit = 20971520;

drop policy if exists "teacher manages student files" on storage.objects;
create policy "teacher manages student files" on storage.objects
for all to authenticated
using (bucket_id = 'student-files' and public.is_teacher())
with check (bucket_id = 'student-files' and public.is_teacher());

drop policy if exists "student reads own or shared files" on storage.objects;
create policy "student reads own or shared files" on storage.objects
for select to authenticated
using (
  bucket_id = 'student-files'
  and public.current_student_id() is not null
  and (
    (storage.foldername(name))[1] = 'shared'
    or (
      (storage.foldername(name))[1] = 'students'
      and (storage.foldername(name))[2] = public.current_student_id()::text
    )
  )
);

-- IMPORTANT SETUP STEP:
-- Replace the email below with the teacher's real login email, remove the leading --,
-- and run that one line in the SQL Editor BEFORE the teacher signs in for the first time.
-- insert into public.teacher_emails (email) values ('teacher@example.com') on conflict do nothing;
