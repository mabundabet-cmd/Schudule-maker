-- Enforce scheduling constraints at approval time, even if a client bypasses the UI.
create unique index if not exists schedule_entries_employee_day_unique
on public.schedule_entries(schedule_id,employee_id,work_date);

create or replace function private.enforce_schedule_approval()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_day integer; v_day_name text; v_shift record; v_count integer;
begin
 if tg_op='DELETE' then
  if old.status='approved' then raise exception 'Approved schedules cannot be deleted'; end if;
  return old;
 end if;
 if tg_op='UPDATE' and old.status='approved' and new is distinct from old then
  raise exception 'Approved schedules are locked';
 end if;
 if new.status<>'approved' then return new; end if;
 if extract(isodow from new.week_start)<>1 then raise exception 'Schedule week must start on Monday'; end if;

 if exists(select 1 from public.schedule_entries se
  left join public.employees e on e.id=se.employee_id
  left join public.shift_templates t on t.id=se.shift_id
  where se.schedule_id=new.id and (e.id is null or t.id is null or e.store_id<>new.store_id
   or t.store_id<>new.store_id or not e.is_active or se.work_date<new.week_start or se.work_date>new.week_start+6))
 then raise exception 'Schedule contains an invalid employee, shift or work date'; end if;

 if exists(select 1 from public.schedule_entries se join public.employees e on e.id=se.employee_id
  where se.schedule_id=new.id and not (e.availability @> array[
   case extract(isodow from se.work_date)::integer when 1 then 'Mon' when 2 then 'Tue'
    when 3 then 'Wed' when 4 then 'Thu' when 5 then 'Fri' when 6 then 'Sat' else 'Sun' end]))
 then raise exception 'Schedule assigns an employee on an unavailable day'; end if;

 for v_day in 0..6 loop
  v_day_name:=case v_day when 0 then 'Mon' when 1 then 'Tue' when 2 then 'Wed'
   when 3 then 'Thu' when 4 then 'Fri' when 5 then 'Sat' else 'Sun' end;
  for v_shift in select id,required_staff from public.shift_templates where store_id=new.store_id loop
   select count(*) into v_count from public.schedule_entries where schedule_id=new.id
    and work_date=new.week_start+v_day and shift_id=v_shift.id;
   if v_count<v_shift.required_staff then raise exception 'Insufficient staffing for shift % on %',v_shift.id,v_day_name; end if;
  end loop;
  for v_shift in select shift_id,position,count from public.shift_requirements
   where store_id=new.store_id and position is not null and v_day_name=any(days) loop
   select count(*) into v_count from public.schedule_entries se join public.employees e on e.id=se.employee_id
    where se.schedule_id=new.id and se.work_date=new.week_start+v_day and se.shift_id=v_shift.shift_id
     and e.position=v_shift.position;
   if v_count<v_shift.count then raise exception 'Missing required role % on %',v_shift.position,v_day_name; end if;
  end loop;
 end loop;

 if exists(select 1 from (
  select se.employee_id,sum(greatest(0,
   (case when t.end_time>t.start_time then extract(epoch from(t.end_time-t.start_time))/60
    else extract(epoch from(t.end_time-t.start_time))/60+1440 end)
   -case when (case when t.end_time>t.start_time then extract(epoch from(t.end_time-t.start_time))/60
    else extract(epoch from(t.end_time-t.start_time))/60+1440 end)>=360 then 30 else 0 end
  ))/60.0 total_hours,max(e.max_weekly_hours) max_hours
  from public.schedule_entries se join public.employees e on e.id=se.employee_id
  join public.shift_templates t on t.id=se.shift_id where se.schedule_id=new.id group by se.employee_id
 ) h where h.total_hours>h.max_hours) then raise exception 'An employee exceeds their weekly hour limit'; end if;

 if exists(with spans as (
  select se.employee_id,se.work_date+t.start_time start_at,
   (se.work_date+t.start_time)+make_interval(mins=>(
    case when t.end_time>t.start_time then extract(epoch from(t.end_time-t.start_time))/60
     else extract(epoch from(t.end_time-t.start_time))/60+1440 end)::integer) end_at
  from public.schedule_entries se join public.shift_templates t on t.id=se.shift_id where se.schedule_id=new.id
 ), ordered as (
  select employee_id,start_at,lag(end_at) over(partition by employee_id order by start_at) previous_end from spans
 ) select 1 from ordered where previous_end is not null and start_at-previous_end<interval '10 hours')
 then raise exception 'An employee has less than 10 hours between shifts'; end if;

 if exists(with ranked_base as (
  select se.employee_id,se.work_date,dense_rank() over(order by t.start_time) shift_rank
  from public.schedule_entries se join public.shift_templates t on t.id=se.shift_id where se.schedule_id=new.id
 ), ranked as (
  select employee_id,work_date,shift_rank,lag(shift_rank) over(partition by employee_id order by work_date) prior_rank from ranked_base
 ) select 1 from ranked where prior_rank is not null and shift_rank<prior_rank)
 then raise exception 'Shift rotation cannot move backwards'; end if;

 if exists(select 1 from public.employees e where e.store_id=new.store_id and e.is_active
  and exists(select 1 from public.schedule_entries se where se.schedule_id=new.id and se.employee_id=e.id)
  and not exists(select 1 from generate_series(0,5) d
   where not exists(select 1 from public.schedule_entries se where se.schedule_id=new.id and se.employee_id=e.id and se.work_date=new.week_start+d)
   and not exists(select 1 from public.schedule_entries se where se.schedule_id=new.id and se.employee_id=e.id and se.work_date=new.week_start+d+1)))
 then raise exception 'Each scheduled employee must receive two consecutive days off'; end if;
 return new;
end;
$$;

create or replace function private.prevent_approved_schedule_entry_changes()
returns trigger language plpgsql security definer set search_path = '' as $$
declare sid uuid; st text;
begin
 sid:=case when tg_op='DELETE' then old.schedule_id else new.schedule_id end;
 select status into st from public.schedules where id=sid;
 if st='approved' then raise exception 'Entries in an approved schedule are locked'; end if;
 if tg_op='DELETE' then return old; else return new; end if;
end;
$$;

revoke all on function private.enforce_schedule_approval() from public;
revoke all on function private.prevent_approved_schedule_entry_changes() from public;
drop trigger if exists enforce_schedule_approval on public.schedules;
create trigger enforce_schedule_approval before insert or update or delete on public.schedules
for each row execute function private.enforce_schedule_approval();
drop trigger if exists prevent_approved_schedule_entry_changes on public.schedule_entries;
create trigger prevent_approved_schedule_entry_changes before insert or update or delete on public.schedule_entries
for each row execute function private.prevent_approved_schedule_entry_changes();
