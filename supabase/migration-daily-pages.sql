-- Per-student daily page: 今日學習內容 + 今日總結 (teacher writes) + to-do list (student ticks).
create table if not exists public.daily_entries (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  entry_date date not null default current_date,
  learning_content text,
  summary text,
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, entry_date)
);
create table if not exists public.todo_items (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  entry_date date not null default current_date,
  title text not null,
  done boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.daily_entries enable row level security;
alter table public.todo_items enable row level security;
grant select, insert, update, delete on public.daily_entries, public.todo_items to authenticated;
drop policy if exists "teacher manages daily entries" on public.daily_entries;
create policy "teacher manages daily entries" on public.daily_entries
  for all to authenticated using (public.is_teacher()) with check (public.is_teacher());
drop policy if exists "student reads own daily entries" on public.daily_entries;
create policy "student reads own daily entries" on public.daily_entries
  for select to authenticated using (published = true and student_id = public.current_student_id());
drop policy if exists "teacher manages todos" on public.todo_items;
create policy "teacher manages todos" on public.todo_items
  for all to authenticated using (public.is_teacher()) with check (public.is_teacher());
drop policy if exists "student manages own todos" on public.todo_items;
create policy "student manages own todos" on public.todo_items
  for all to authenticated
  using (student_id = public.current_student_id())
  with check (student_id = public.current_student_id());
select table_name from information_schema.tables
where table_schema='public' and table_name in ('daily_entries','todo_items') order by table_name;
