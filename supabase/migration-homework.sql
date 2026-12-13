-- Homework: teacher assigns (one student or all), student submits text/link/file, teacher comments.
create table if not exists public.homework_assignments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid references public.students(id) on delete cascade,
  title text not null,
  instructions text,
  due_date date,
  published boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.homework_submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.homework_assignments(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  content text,
  external_url text,
  storage_path text,
  file_name text,
  status text not null default 'submitted' check (status in ('submitted','reviewed')),
  teacher_comment text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (assignment_id, student_id)
);
alter table public.homework_assignments enable row level security;
alter table public.homework_submissions enable row level security;
grant select, insert, update, delete on public.homework_assignments, public.homework_submissions to authenticated;
drop policy if exists "teacher manages homework" on public.homework_assignments;
create policy "teacher manages homework" on public.homework_assignments
  for all to authenticated using (public.is_teacher()) with check (public.is_teacher());
drop policy if exists "student reads own homework" on public.homework_assignments;
create policy "student reads own homework" on public.homework_assignments
  for select to authenticated using (published = true and public.current_student_id() is not null and (student_id is null or student_id = public.current_student_id()));
drop policy if exists "teacher manages submissions" on public.homework_submissions;
create policy "teacher manages submissions" on public.homework_submissions
  for all to authenticated using (public.is_teacher()) with check (public.is_teacher());
drop policy if exists "student manages own submissions" on public.homework_submissions;
create policy "student manages own submissions" on public.homework_submissions
  for all to authenticated
  using (student_id = public.current_student_id())
  with check (student_id = public.current_student_id());
drop policy if exists "student uploads own homework files" on storage.objects;
create policy "student uploads own homework files" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'student-files' and (storage.foldername(name))[1] = 'students' and (storage.foldername(name))[2] = public.current_student_id()::text);
select table_name from information_schema.tables
where table_schema='public' and table_name in ('homework_assignments','homework_submissions') order by table_name;
