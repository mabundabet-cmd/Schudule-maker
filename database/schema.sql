-- Schedule Maker baseline schema for a fresh Supabase project.
-- Run this file once in the Supabase SQL Editor, then apply every migration
-- in database/migrations in date/name order.
-- Existing production projects should use migrations only; do not rerun baseline.

create extension if not exists pgcrypto;
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create table public.stores (
 id uuid primary key default gen_random_uuid(),
 company_name text not null check (char_length(company_name) between 2 and 120),
 name text not null check (char_length(name) between 2 and 120),
 created_by uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now()
);
create table public.store_members (
 store_id uuid not null references public.stores(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 role text not null default 'manager' check (role in ('owner','manager')),
 created_at timestamptz not null default now(),
 primary key (store_id,user_id)
);
create table public.positions (
 id uuid primary key default gen_random_uuid(),
 store_id uuid not null references public.stores(id) on delete cascade,
 name text not null check (char_length(name) between 1 and 60),
 sort_order integer not null default 0,
 constraint positions_store_id_name_key unique(store_id,name)
);
create table public.shift_templates (
 id uuid primary key default gen_random_uuid(),
 store_id uuid not null references public.stores(id) on delete cascade,
 name text not null check (char_length(name) between 1 and 60),
 start_time time not null,
 end_time time not null check(start_time<>end_time),
 required_staff integer not null default 2 check (required_staff between 0 and 200)
);
create table public.employees (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 store_id uuid not null references public.stores(id) on delete cascade,
 full_name text not null check (char_length(full_name) between 2 and 100),
 position text not null,
 max_weekly_hours integer not null default 40 check (max_weekly_hours between 1 and 70),
 availability text[] not null default array['Mon','Tue','Wed','Thu','Fri','Sat','Sun'],
 is_active boolean not null default true,
 created_at timestamptz not null default now(),
 constraint employees_availability_not_empty check(cardinality(availability)>0),
 constraint employees_store_position_fkey foreign key(store_id,position) references public.positions(store_id,name) on update cascade on delete restrict
);
create table public.schedules (
 id uuid primary key default gen_random_uuid(),
 store_id uuid not null references public.stores(id) on delete cascade,
 week_start date not null,
 created_at timestamptz not null default now(),
 constraint schedules_store_id_week_start_key unique(store_id,week_start)
);
create table public.schedule_entries (
 id uuid primary key default gen_random_uuid(),
 schedule_id uuid not null references public.schedules(id) on delete cascade,
 store_id uuid not null references public.stores(id) on delete cascade,
 employee_id uuid not null references public.employees(id) on delete cascade,
 shift_id uuid not null references public.shift_templates(id) on delete cascade,
 work_date date not null,
 constraint schedule_entries_schedule_id_employee_id_work_date_key unique(schedule_id,employee_id,work_date)
);
create table public.shift_requirements (
 id uuid primary key default gen_random_uuid(),
 store_id uuid not null references public.stores(id) on delete cascade,
 shift_id uuid not null references public.shift_templates(id) on delete cascade,
 days text[] not null default array['Mon','Tue','Wed','Thu','Fri','Sat','Sun'],
 position text,
 count integer not null default 1 check (count between 0 and 200),
 created_at timestamptz not null default now(),
 constraint shift_requirements_store_position_fkey foreign key(store_id,position) references public.positions(store_id,name) on update cascade on delete restrict
);

create index store_members_user_id_idx on public.store_members(user_id);
create index employees_store_id_idx on public.employees(store_id);
create index employees_store_position_idx on public.employees(store_id,position);
create index positions_store_id_idx on public.positions(store_id);
create unique index positions_store_name_ci_unique on public.positions(store_id,lower(name));
create index shift_templates_store_id_idx on public.shift_templates(store_id);
create index schedules_store_id_idx on public.schedules(store_id);
create index schedule_entries_schedule_id_idx on public.schedule_entries(schedule_id);
create index schedule_entries_store_id_idx on public.schedule_entries(store_id);
create index shift_requirements_store_id_idx on public.shift_requirements(store_id);
create index shift_requirements_store_position_idx on public.shift_requirements(store_id,position) where position is not null;
create index schedules_approved_by_idx on public.schedules(approved_by) where approved_by is not null;

create or replace function private.is_store_member(sid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
 select exists(select 1 from public.store_members sm where sm.store_id=sid and sm.user_id=(select auth.uid()));
$$;
revoke all on function private.is_store_member(uuid) from public;
grant execute on function private.is_store_member(uuid) to authenticated;

alter table public.stores enable row level security;
alter table public.store_members enable row level security;
alter table public.positions enable row level security;
alter table public.shift_templates enable row level security;
alter table public.employees enable row level security;
alter table public.schedules enable row level security;
alter table public.schedule_entries enable row level security;
alter table public.shift_requirements enable row level security;

create policy "Members read store" on public.stores for select to authenticated
 using (created_by=(select auth.uid()) or private.is_store_member(id));
create policy "Owners create stores" on public.stores for insert to authenticated
 with check (created_by=(select auth.uid()));
create policy "Members update store" on public.stores for update to authenticated
 using (private.is_store_member(id)) with check (private.is_store_member(id));

create policy "Read own memberships" on public.store_members for select to authenticated
 using (user_id=(select auth.uid()) or private.is_store_member(store_id));
create policy "Users create own store membership" on public.store_members for insert to authenticated
 with check (user_id=(select auth.uid()) and role='owner' and exists(
  select 1 from public.stores s where s.id=store_members.store_id and s.created_by=(select auth.uid())
 ));

create policy "Members manage positions" on public.positions for all to authenticated
 using (private.is_store_member(store_id)) with check (private.is_store_member(store_id));
create policy "Members manage shifts" on public.shift_templates for all to authenticated
 using (private.is_store_member(store_id)) with check (private.is_store_member(store_id));
create policy "Members manage employees" on public.employees for all to authenticated
 using (private.is_store_member(store_id)) with check (private.is_store_member(store_id));
create policy "Members manage schedules" on public.schedules for all to authenticated
 using (private.is_store_member(store_id)) with check (private.is_store_member(store_id));
create policy "Members manage schedule entries" on public.schedule_entries for all to authenticated
 using (private.is_store_member(store_id)) with check (private.is_store_member(store_id));
create policy "Members manage requirements" on public.shift_requirements for all to authenticated
 using (private.is_store_member(store_id)) with check (private.is_store_member(store_id));

grant select,insert,update,delete on public.stores,public.store_members,public.positions,
 public.shift_templates,public.employees,public.schedules,public.schedule_entries,
 public.shift_requirements to authenticated;
grant usage,select on all sequences in schema public to authenticated;

create or replace function public.create_workspace(p_company text,p_store text,p_positions text[],p_shifts jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare sid uuid; s jsonb; pname text; i integer:=0; current_user_id uuid:=(select auth.uid());
begin
 if current_user_id is null then raise exception 'Authentication required'; end if;
 if char_length(btrim(coalesce(p_company,'')))<2 or char_length(btrim(coalesce(p_store,'')))<2 then raise exception 'Company and store names are required'; end if;
 if (select count(*) from public.stores where created_by=current_user_id)>=5 then raise exception 'Workspace limit reached'; end if;
 if coalesce(array_length(p_positions,1),0)>30 then raise exception 'Too many positions'; end if;
 if jsonb_typeof(coalesce(p_shifts,'[]'::jsonb))<>'array' or jsonb_array_length(coalesce(p_shifts,'[]'::jsonb))>20 then raise exception 'Invalid shifts'; end if;
 if coalesce(array_length(p_positions,1),0)=0 or jsonb_array_length(coalesce(p_shifts,'[]'::jsonb))=0 then raise exception 'At least one position and one shift are required'; end if;
 insert into public.stores(company_name,name,created_by) values(btrim(p_company),btrim(p_store),current_user_id) returning id into sid;
 insert into public.store_members(store_id,user_id,role) values(sid,current_user_id,'owner');
 foreach pname in array p_positions loop
  if char_length(btrim(coalesce(pname,''))) between 1 and 60 then
   insert into public.positions(store_id,name,sort_order) values(sid,btrim(pname),i); i:=i+1;
  end if;
 end loop;
 if i=0 then raise exception 'At least one valid position is required'; end if;
 for s in select value from jsonb_array_elements(coalesce(p_shifts,'[]'::jsonb)) loop
  if char_length(btrim(coalesce(s->>'name',''))) not between 1 and 60
   or coalesce(s->>'start','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
   or coalesce(s->>'end','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
   raise exception 'Each shift needs a name and valid start/end times';
  end if;
  insert into public.shift_templates(store_id,name,start_time,end_time)
   values(sid,btrim(s->>'name'),(s->>'start')::time,(s->>'end')::time);
 end loop;
 return sid;
end;
$$;
revoke all on function public.create_workspace(text,text,text[],jsonb) from public;
grant execute on function public.create_workspace(text,text,text[],jsonb) to authenticated;
