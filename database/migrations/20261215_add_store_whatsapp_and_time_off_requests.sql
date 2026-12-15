alter table public.employees add column if not exists whatsapp_phone text;
create unique index if not exists employees_store_whatsapp_phone_unique on public.employees(store_id, whatsapp_phone) where whatsapp_phone is not null;
create unique index if not exists employees_store_id_id_unique on public.employees(store_id,id);
create table if not exists public.whatsapp_channels (
 id uuid primary key default gen_random_uuid(),
 store_id uuid not null unique references public.stores(id) on delete cascade,
 phone_number_id text not null unique,
 business_account_id text,
 display_phone_number text,
 encrypted_access_token text not null,
 is_active boolean not null default true,
 connected_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists public.time_off_requests (
 id uuid primary key default gen_random_uuid(),
 store_id uuid not null references public.stores(id) on delete cascade,
 employee_id uuid not null,
 requested_date date not null,
 reason text,
 source text not null default 'whatsapp' check (source in ('whatsapp','manager','web')),
 status text not null default 'pending' check (status in ('pending','approved','declined','cancelled')),
 whatsapp_message_id text,
 manager_note text,
 reviewed_by uuid references auth.users(id) on delete set null,
 reviewed_at timestamptz,
 created_at timestamptz not null default now(),
 constraint time_off_requests_store_employee_fk foreign key(store_id,employee_id) references public.employees(store_id,id) on delete cascade
);
create unique index if not exists time_off_requests_pending_unique on public.time_off_requests(employee_id,requested_date) where status in ('pending','approved');
create index if not exists time_off_requests_store_status_date_idx on public.time_off_requests(store_id,status,requested_date);
alter table public.whatsapp_channels enable row level security;
alter table public.time_off_requests enable row level security;
drop policy if exists "Store members manage WhatsApp channel" on public.whatsapp_channels;
create policy "Store members manage WhatsApp channel" on public.whatsapp_channels for all to authenticated using (private.is_store_member(store_id)) with check (private.is_store_member(store_id));
drop policy if exists "Store members manage time off requests" on public.time_off_requests;
create policy "Store members manage time off requests" on public.time_off_requests for all to authenticated using (private.is_store_member(store_id)) with check (private.is_store_member(store_id));
grant select,insert,update,delete on public.whatsapp_channels,public.time_off_requests to authenticated;