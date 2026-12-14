-- Portal settings (countdown dates), note audiences (all / S4 / S5 / S6 /
-- individual), and teacher cleanup of unmatched accounts.
-- Run after schema.sql and the other migration-*.sql files. Safe to re-run.

create table if not exists public.portal_settings (
  key text primary key,
  value text,
  updated_at timestamptz not null default now()
);
alter table public.portal_settings enable row level security;
grant select, insert, update, delete on public.portal_settings to authenticated;
drop policy if exists "anyone signed in reads portal settings" on public.portal_settings;
create policy "anyone signed in reads portal settings" on public.portal_settings
for select to authenticated using (true);
drop policy if exists "teacher manages portal settings" on public.portal_settings;
create policy "teacher manages portal settings" on public.portal_settings
for all to authenticated
using (public.is_teacher()) with check (public.is_teacher());

insert into public.portal_settings (key, value) values
  ('speaking_exam_date', '2027-03-01'),
  ('paper1_date', '2027-04-09'),
  ('paper2_date', '2027-04-09'),
  ('paper3_date', '2027-04-10')
on conflict (key) do nothing;

alter table public.resources
  add column if not exists audience text not null default 'all';

drop policy if exists "student reads own or shared resources" on public.resources;
create policy "student reads own or shared resources" on public.resources
for select to authenticated
using (
  published = true
  and public.current_student_id() is not null
  and (
    student_id = public.current_student_id()
    or (
      student_id is null
      and (
        coalesce(audience, 'all') = 'all'
        or audience = (select form_level from public.students
                       where id = public.current_student_id())
      )
    )
  )
);

drop policy if exists "student reads own or shared files" on storage.objects;
create policy "student reads own or shared files" on storage.objects
for select to authenticated
using (
  bucket_id = 'student-files'
  and public.current_student_id() is not null
  and (
    (storage.foldername(name))[1] = 'shared'
    or (
      (storage.foldername(name))[1] in ('shared-s4', 'shared-s5', 'shared-s6')
      and upper(substring((storage.foldername(name))[1] from 8)) =
          (select form_level from public.students
           where id = public.current_student_id())
    )
    or (
      (storage.foldername(name))[1] = 'students'
      and (storage.foldername(name))[2] = public.current_student_id()::text
    )
  )
);

grant delete on public.profiles to authenticated;
drop policy if exists "teacher deletes student profiles" on public.profiles;
create policy "teacher deletes student profiles" on public.profiles
for delete to authenticated
using (public.is_teacher() and role = 'student');
