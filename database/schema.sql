create extension if not exists pgcrypto;
create table if not exists public.employees(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 full_name text not null check(char_length(full_name) between 2 and 100),
 position text not null,
 max_weekly_hours integer not null default 40 check(max_weekly_hours between 1 and 70),
 availability text[] not null default array['Mon','Tue','Wed','Thu','Fri','Sat','Sun'],
 is_active boolean not null default true,
 created_at timestamptz not null default now()
);
alter table public.employees enable row level security;
drop policy if exists "Users manage own employees" on public.employees;
create policy "Users manage own employees" on public.employees for all to authenticated using(auth.uid()=user_id) with check(auth.uid()=user_id);
create index if not exists employees_user_id_idx on public.employees(user_id);
