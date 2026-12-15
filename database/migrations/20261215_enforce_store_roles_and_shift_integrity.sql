create unique index if not exists positions_store_name_ci_unique
 on public.positions(store_id,lower(name));
alter table public.employees
 add constraint employees_store_position_fkey
 foreign key(store_id,position) references public.positions(store_id,name) on update cascade on delete restrict;
alter table public.shift_requirements
 add constraint shift_requirements_store_position_fkey
 foreign key(store_id,position) references public.positions(store_id,name) on update cascade on delete restrict;
alter table public.employees
 add constraint employees_availability_not_empty check(cardinality(availability)>0);
alter table public.shift_templates
 add constraint shift_templates_nonzero_duration check(start_time<>end_time);
