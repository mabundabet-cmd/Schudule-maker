create index if not exists employees_store_position_idx on public.employees(store_id,position);
create index if not exists shift_requirements_store_position_idx on public.shift_requirements(store_id,position) where position is not null;
