-- Keep one copy of each unique index and index the approval audit FK.
drop index if exists public.schedule_entries_employee_day_unique;
drop index if exists public.schedules_store_week_unique;
create index if not exists schedules_approved_by_idx
  on public.schedules(approved_by) where approved_by is not null;
