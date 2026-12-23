-- Cover the time-off request foreign keys used by manager review and employee lookups.
create index if not exists time_off_requests_reviewed_by_idx
  on public.time_off_requests(reviewed_by);

create index if not exists time_off_requests_store_employee_idx
  on public.time_off_requests(store_id, employee_id);
