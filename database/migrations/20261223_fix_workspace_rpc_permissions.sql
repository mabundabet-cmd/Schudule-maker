-- Keep workspace creation under the caller's RLS permissions.
-- The authenticated role receives only the INSERT privileges needed by the
-- existing ownership policies; this function remains SECURITY INVOKER.

grant insert on public.stores, public.store_members to authenticated;

create or replace function public.create_workspace(
  p_company text,
  p_store text,
  p_positions text[],
  p_shifts jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  sid uuid;
  s jsonb;
  pname text;
  i integer := 0;
  current_user_id uuid := (select auth.uid());
begin
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;

  if pg_catalog.char_length(pg_catalog.btrim(coalesce(p_company, ''))) < 2
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_store, ''))) < 2 then
    raise exception 'Company and store names are required';
  end if;

  if (select count(*) from public.stores where created_by = current_user_id) >= 5 then
    raise exception 'Workspace limit reached';
  end if;

  if coalesce(pg_catalog.array_length(p_positions, 1), 0) > 30 then
    raise exception 'Too many positions';
  end if;

  if pg_catalog.jsonb_typeof(coalesce(p_shifts, '[]'::jsonb)) <> 'array'
     or pg_catalog.jsonb_array_length(coalesce(p_shifts, '[]'::jsonb)) > 20 then
    raise exception 'Invalid shifts';
  end if;

  if coalesce(pg_catalog.array_length(p_positions, 1), 0) = 0
     or pg_catalog.jsonb_array_length(coalesce(p_shifts, '[]'::jsonb)) = 0 then
    raise exception 'At least one position and one shift are required';
  end if;

  insert into public.stores(company_name, name, created_by)
  values (pg_catalog.btrim(p_company), pg_catalog.btrim(p_store), current_user_id)
  returning id into sid;

  insert into public.store_members(store_id, user_id, role)
  values (sid, current_user_id, 'owner');

  foreach pname in array p_positions loop
    if pg_catalog.char_length(pg_catalog.btrim(coalesce(pname, ''))) between 1 and 60 then
      insert into public.positions(store_id, name, sort_order)
      values (sid, pg_catalog.btrim(pname), i);
      i := i + 1;
    end if;
  end loop;

  if i = 0 then
    raise exception 'At least one valid position is required';
  end if;

  for s in select value from pg_catalog.jsonb_array_elements(coalesce(p_shifts, '[]'::jsonb))
  loop
    if pg_catalog.char_length(pg_catalog.btrim(coalesce(s->>'name', ''))) not between 1 and 60
       or coalesce(s->>'start', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
       or coalesce(s->>'end', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
      raise exception 'Each shift needs a name and valid start/end times';
    end if;

    insert into public.shift_templates(store_id, name, start_time, end_time)
    values (sid, pg_catalog.btrim(s->>'name'), (s->>'start')::time, (s->>'end')::time);
  end loop;

  return sid;
end;
$function$;

revoke all on function public.create_workspace(text,text,text[],jsonb) from public, anon;
grant execute on function public.create_workspace(text,text,text[],jsonb) to authenticated;
