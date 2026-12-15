alter table public.schedules
  add column if not exists status text not null default 'draft',
  add column if not exists approved_by uuid references auth.users(id),
  add column if not exists approved_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();

alter table public.schedules drop constraint if exists schedules_status_check;
alter table public.schedules add constraint schedules_status_check check (status in ('draft','approved'));

create unique index if not exists schedules_store_week_unique on public.schedules(store_id,week_start);

create or replace function public.replace_schedule_draft(p_store_id uuid,p_week_start date,p_entries jsonb)
returns uuid language plpgsql set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_schedule_id uuid;
  v_item jsonb;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if not private.is_store_member(p_store_id) then raise exception 'You are not a member of this store'; end if;
  if extract(isodow from p_week_start) <> 1 then raise exception 'Week must start on Monday'; end if;
  if jsonb_typeof(p_entries) <> 'array' then raise exception 'Entries must be an array'; end if;
  if jsonb_array_length(p_entries) > 2000 then raise exception 'Too many schedule entries'; end if;

  for v_item in select value from jsonb_array_elements(p_entries)
  loop
    if not exists (select 1 from public.employees e where e.id=(v_item->>'employee_id')::uuid and e.store_id=p_store_id and e.is_active)
      then raise exception 'An employee is invalid or inactive'; end if;
    if not exists (select 1 from public.shift_templates t where t.id=(v_item->>'shift_id')::uuid and t.store_id=p_store_id)
      then raise exception 'A shift does not belong to this store'; end if;
    if (v_item->>'work_date')::date < p_week_start or (v_item->>'work_date')::date > p_week_start+6
      then raise exception 'A work date is outside the selected week'; end if;
  end loop;

  if exists (
    select 1 from (select (x->>'employee_id')::uuid employee_id,(x->>'work_date')::date work_date
      from jsonb_array_elements(p_entries) x) q
    group by employee_id,work_date having count(*)>1
  ) then raise exception 'An employee cannot have two shifts on the same day'; end if;

  insert into public.schedules(store_id,week_start,status,approved_by,approved_at,updated_at)
  values(p_store_id,p_week_start,'draft',null,null,now())
  on conflict(store_id,week_start) do update
    set status='draft',approved_by=null,approved_at=null,updated_at=now()
    where public.schedules.status='draft'
  returning id into v_schedule_id;

  if v_schedule_id is null then raise exception 'This schedule is already approved. It cannot be replaced.'; end if;

  delete from public.schedule_entries where schedule_id=v_schedule_id;
  insert into public.schedule_entries(schedule_id,store_id,employee_id,shift_id,work_date)
  select v_schedule_id,p_store_id,(x->>'employee_id')::uuid,(x->>'shift_id')::uuid,(x->>'work_date')::date
  from jsonb_array_elements(p_entries) x;
  return v_schedule_id;
end;
$$;

revoke all on function public.replace_schedule_draft(uuid,date,jsonb) from public;
grant execute on function public.replace_schedule_draft(uuid,date,jsonb) to authenticated;
