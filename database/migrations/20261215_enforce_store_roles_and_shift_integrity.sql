create unique index if not exists positions_store_name_ci_unique
 on public.positions(store_id,lower(name));
do $$
begin
 if not exists(select 1 from pg_constraint where conname='employees_store_position_fkey' and conrelid='public.employees'::regclass) then
  alter table public.employees add constraint employees_store_position_fkey
   foreign key(store_id,position) references public.positions(store_id,name) on update cascade on delete restrict;
 end if;
 if not exists(select 1 from pg_constraint where conname='shift_requirements_store_position_fkey' and conrelid='public.shift_requirements'::regclass) then
  alter table public.shift_requirements add constraint shift_requirements_store_position_fkey
   foreign key(store_id,position) references public.positions(store_id,name) on update cascade on delete restrict;
 end if;
 if not exists(select 1 from pg_constraint where conname='employees_availability_not_empty' and conrelid='public.employees'::regclass) then
  alter table public.employees add constraint employees_availability_not_empty check(cardinality(availability)>0);
 end if;
 if not exists(select 1 from pg_constraint where conname='shift_templates_nonzero_duration' and conrelid='public.shift_templates'::regclass) then
  alter table public.shift_templates add constraint shift_templates_nonzero_duration check(start_time<>end_time);
 end if;
end $$;
