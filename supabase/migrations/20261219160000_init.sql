-- Cobrix · initial schema (one install = one lender = one Supabase project).
-- Every table has RLS. The anon key can read or write nothing; only signed-in staff can.

create extension if not exists pgcrypto;

create schema if not exists private;
revoke all on schema private from public;

-- ---------- Settings (single row) ----------
create table public.settings (
  id boolean primary key default true check (id),
  business_name text not null default '',
  owner_name text not null default '',
  phone text not null default '',
  city text not null default '',
  currency text not null default 'COP',
  default_interest_type text not null default 'flat' check (default_interest_type in ('flat', 'interest_only', 'amortized')),
  default_interest_rate numeric(6, 2) not null default 20,
  default_frequency text not null default 'weekly' check (default_frequency in ('daily', 'weekly', 'biweekly', 'monthly')),
  default_installments int not null default 4 check (default_installments between 1 and 400),
  skip_sundays boolean not null default true,
  skip_saturdays boolean not null default false,
  skip_holidays boolean not null default true,
  default_late_fee_mode text not null default 'none' check (default_late_fee_mode in ('none', 'fixed_per_day', 'percent_per_day')),
  default_late_fee_value numeric(12, 2) not null default 0,
  default_grace_days int not null default 0,
  usury_rate_ea numeric(6, 2) not null default 25,
  show_usury_check boolean not null default false,
  late_threshold_installments int not null default 3,
  receipt_footer text not null default '',
  updated_at timestamptz not null default now()
);
insert into public.settings (id) values (true);

-- ---------- People ----------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '',
  role text not null default 'collector' check (role in ('owner', 'admin', 'collector')),
  phone text not null default '',
  avatar_color text not null default '#C6FF3D',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- The first user created in Authentication becomes the owner; later ones start as collectors.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, name, role)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'name', ''), split_part(new.email, '@', 1)),
    case when exists (select 1 from public.profiles) then 'collector' else 'owner' end
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

create or replace function private.my_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.profiles where id = (select auth.uid()) and active
$$;

create or replace function private.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and active)
$$;

create or replace function private.is_manager()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and active and role in ('owner', 'admin'))
$$;

-- ---------- Routes ----------
create table public.routes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  color text not null default '#C6FF3D',
  collector_id uuid references public.profiles (id) on delete set null,
  zone_center jsonb,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index routes_collector_idx on public.routes (collector_id);

-- Every install starts with one route so the first client can be created right away.
insert into public.routes (name, description, zone_center) values ('Ruta principal', '', '{"lat": 4.5339, "lng": -75.6811}');

-- Managers see every route; a collector only sees the routes assigned to them.
create or replace function private.can_see_route(r uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_manager()
    or (private.is_staff() and exists (select 1 from public.routes where id = r and collector_id = (select auth.uid())))
$$;

-- ---------- Clients ----------
create table public.clients (
  id uuid primary key default gen_random_uuid(),
  first_name text not null,
  last_name text not null default '',
  document_id text not null default '',
  phone text not null default '',
  address text not null default '',
  neighborhood text not null default '',
  city text not null default '',
  location jsonb,
  route_id uuid not null references public.routes (id),
  route_order int not null default 0,
  occupation text not null default '',
  business_name text not null default '',
  reference jsonb,
  guarantor jsonb,
  notes text not null default '',
  blocked boolean not null default false,
  data_consent_at timestamptz,
  created_at timestamptz not null default now()
);
create index clients_route_idx on public.clients (route_id);

-- ---------- Loans ----------
create sequence public.loan_code_seq;

create table public.loans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  client_id uuid not null references public.clients (id),
  route_id uuid not null references public.routes (id),
  principal bigint not null check (principal > 0),
  interest_type text not null default 'flat' check (interest_type in ('flat', 'interest_only', 'amortized')),
  interest_rate numeric(6, 2) not null check (interest_rate >= 0),
  frequency text not null check (frequency in ('daily', 'weekly', 'biweekly', 'monthly')),
  installments_count int not null check (installments_count between 1 and 400),
  start_date date not null,
  skip_sundays boolean not null default true,
  skip_saturdays boolean not null default false,
  skip_holidays boolean not null default true,
  late_fee_mode text not null default 'none' check (late_fee_mode in ('none', 'fixed_per_day', 'percent_per_day')),
  late_fee_value numeric(12, 2) not null default 0,
  grace_days int not null default 0,
  total_amount bigint not null,
  installment_amount bigint not null,
  schedule jsonb not null,
  status text not null default 'active' check (status in ('active', 'paid', 'renewed', 'cancelled', 'written_off')),
  renewed_from_id uuid references public.loans (id),
  renewed_to_id uuid references public.loans (id),
  disbursed_amount bigint not null,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  notes text not null default ''
);
create index loans_client_idx on public.loans (client_id);
create index loans_route_idx on public.loans (route_id);
create index loans_status_idx on public.loans (status);

-- The server always assigns the human code (P-0001…), even if a phone created the loan offline.
create or replace function private.assign_loan_code()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.code := 'P-' || lpad(nextval('public.loan_code_seq')::text, 4, '0');
  return new;
end;
$$;
create trigger loans_assign_code before insert on public.loans
  for each row execute function private.assign_loan_code();

-- ---------- Payments, visits ----------
create sequence public.receipt_no_seq;

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  receipt_no bigint not null unique,
  loan_id uuid not null references public.loans (id),
  client_id uuid not null references public.clients (id),
  route_id uuid not null references public.routes (id),
  amount bigint not null check (amount > 0),
  kind text not null check (kind in ('installment', 'partial', 'renewal', 'late_fee', 'opening')),
  method text not null default 'cash' check (method in ('cash', 'transfer')),
  paid_at timestamptz not null default now(),
  collector_id uuid references public.profiles (id),
  location jsonb,
  note text not null default '',
  voided boolean not null default false,
  void_reason text,
  voided_by uuid references public.profiles (id),
  voided_at timestamptz,
  created_at timestamptz not null default now()
);
create index payments_loan_idx on public.payments (loan_id);
create index payments_paid_at_idx on public.payments (paid_at);
create index payments_route_idx on public.payments (route_id);

create or replace function private.assign_receipt_no()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.receipt_no := nextval('public.receipt_no_seq');
  return new;
end;
$$;
create trigger payments_assign_receipt before insert on public.payments
  for each row execute function private.assign_receipt_no();

create table public.visits (
  id uuid primary key default gen_random_uuid(),
  loan_id uuid not null references public.loans (id),
  client_id uuid not null references public.clients (id),
  route_id uuid not null references public.routes (id),
  result text not null check (result in ('no_payment', 'not_home', 'promise')),
  note text not null default '',
  promise_date date,
  visited_at timestamptz not null default now(),
  collector_id uuid references public.profiles (id),
  location jsonb
);
create index visits_loan_idx on public.visits (loan_id);

-- ---------- Guarantees and documents (files live in the Worker storage (KV or R2); here only their keys) ----------
create table public.collaterals (
  id uuid primary key default gen_random_uuid(),
  loan_id uuid references public.loans (id),
  client_id uuid not null references public.clients (id),
  description text not null,
  estimated_value bigint not null default 0,
  status text not null default 'held' check (status in ('held', 'returned', 'sold', 'executed')),
  photos jsonb not null default '[]'::jsonb,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index collaterals_client_idx on public.collaterals (client_id);
create index collaterals_loan_idx on public.collaterals (loan_id);

create table public.client_files (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id),
  kind text not null check (kind in ('id_front', 'id_back', 'photo', 'house', 'business', 'contract', 'signature', 'other')),
  file_key text not null,
  label text not null default '',
  created_at timestamptz not null default now()
);
create index client_files_client_idx on public.client_files (client_id);

create or replace function private.can_see_client(c uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.clients where id = c and private.can_see_route(route_id))
$$;

-- ---------- Cash and capital ----------
create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  route_id uuid not null references public.routes (id),
  collector_id uuid references public.profiles (id),
  category text not null check (category in ('fuel', 'food', 'transport', 'maintenance', 'other')),
  concept text not null default '',
  amount bigint not null check (amount > 0),
  created_at timestamptz not null default now()
);
create index expenses_date_idx on public.expenses (date);

create table public.cash_bases (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  route_id uuid not null references public.routes (id),
  amount bigint not null check (amount >= 0),
  unique (date, route_id)
);

create table public.cash_closings (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  route_id uuid not null references public.routes (id),
  collector_id uuid references public.profiles (id),
  base bigint not null,
  collected bigint not null,
  disbursed bigint not null,
  expenses bigint not null,
  expected bigint not null,
  counted bigint not null,
  difference bigint not null,
  notes text not null default '',
  closed_at timestamptz not null default now(),
  closed_by uuid references public.profiles (id)
);
create index cash_closings_date_idx on public.cash_closings (date);

-- Money the owner puts into or takes out of the business (not loans, not collections).
create table public.capital_movements (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  kind text not null check (kind in ('injection', 'withdrawal')),
  amount bigint not null check (amount > 0),
  note text not null default '',
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

-- ---------- Audit, notifications ----------
create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  at timestamptz not null default now(),
  user_id uuid references public.profiles (id),
  action text not null,
  entity_id uuid,
  detail text not null default ''
);
create index audit_log_at_idx on public.audit_log (at desc);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text not null default '',
  created_at timestamptz not null default now()
);

create table public.notification_reads (
  user_id uuid not null references public.profiles (id) on delete cascade,
  key text not null,
  read_at timestamptz not null default now(),
  primary key (user_id, key)
);

-- ---------- Row level security ----------
alter table public.settings enable row level security;
alter table public.profiles enable row level security;
alter table public.routes enable row level security;
alter table public.clients enable row level security;
alter table public.loans enable row level security;
alter table public.payments enable row level security;
alter table public.visits enable row level security;
alter table public.collaterals enable row level security;
alter table public.client_files enable row level security;
alter table public.expenses enable row level security;
alter table public.cash_bases enable row level security;
alter table public.cash_closings enable row level security;
alter table public.capital_movements enable row level security;
alter table public.audit_log enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.notification_reads enable row level security;

create policy settings_select_staff on public.settings for select to authenticated using ((select private.is_staff()));
create policy settings_update_manager on public.settings for update to authenticated using ((select private.is_manager())) with check ((select private.is_manager()));

create policy profiles_select_staff on public.profiles for select to authenticated using ((select private.is_staff()));
create policy profiles_update_manager on public.profiles for update to authenticated using ((select private.is_manager())) with check ((select private.is_manager()));

create policy routes_select_visible on public.routes for select to authenticated using (private.can_see_route(id));
create policy routes_insert_manager on public.routes for insert to authenticated with check ((select private.is_manager()));
create policy routes_update_manager on public.routes for update to authenticated using ((select private.is_manager())) with check ((select private.is_manager()));

create policy clients_select_visible on public.clients for select to authenticated using (private.can_see_route(route_id));
create policy clients_insert_visible on public.clients for insert to authenticated with check (private.can_see_route(route_id));
create policy clients_update_visible on public.clients for update to authenticated using (private.can_see_route(route_id)) with check (private.can_see_route(route_id));

create policy loans_select_visible on public.loans for select to authenticated using (private.can_see_route(route_id));
create policy loans_insert_visible on public.loans for insert to authenticated with check (private.can_see_route(route_id) and created_by = (select auth.uid()));
create policy loans_update_visible on public.loans for update to authenticated using (private.can_see_route(route_id)) with check (private.can_see_route(route_id));

create policy payments_select_visible on public.payments for select to authenticated using (private.can_see_route(route_id));
create policy payments_insert_own on public.payments for insert to authenticated
  with check (private.can_see_route(route_id) and (collector_id = (select auth.uid()) or (select private.is_manager())));
create policy payments_update_manager on public.payments for update to authenticated using ((select private.is_manager())) with check ((select private.is_manager()));

create policy visits_select_visible on public.visits for select to authenticated using (private.can_see_route(route_id));
create policy visits_insert_own on public.visits for insert to authenticated
  with check (private.can_see_route(route_id) and (collector_id = (select auth.uid()) or (select private.is_manager())));

create policy collaterals_select_visible on public.collaterals for select to authenticated using (private.can_see_client(client_id));
create policy collaterals_insert_visible on public.collaterals for insert to authenticated with check (private.can_see_client(client_id));
create policy collaterals_update_visible on public.collaterals for update to authenticated using (private.can_see_client(client_id)) with check (private.can_see_client(client_id));

create policy client_files_select_visible on public.client_files for select to authenticated using (private.can_see_client(client_id));
create policy client_files_insert_visible on public.client_files for insert to authenticated with check (private.can_see_client(client_id));

create policy expenses_select_visible on public.expenses for select to authenticated using (private.can_see_route(route_id));
create policy expenses_insert_visible on public.expenses for insert to authenticated with check (private.can_see_route(route_id));

create policy cash_bases_select_visible on public.cash_bases for select to authenticated using (private.can_see_route(route_id));
create policy cash_bases_insert_manager on public.cash_bases for insert to authenticated with check ((select private.is_manager()));
create policy cash_bases_update_manager on public.cash_bases for update to authenticated using ((select private.is_manager())) with check ((select private.is_manager()));

create policy cash_closings_select_visible on public.cash_closings for select to authenticated using (private.can_see_route(route_id));
create policy cash_closings_insert_visible on public.cash_closings for insert to authenticated with check (private.can_see_route(route_id));

create policy capital_select_manager on public.capital_movements for select to authenticated using ((select private.is_manager()));
create policy capital_insert_manager on public.capital_movements for insert to authenticated with check ((select private.is_manager()));

create policy audit_select_manager on public.audit_log for select to authenticated using ((select private.is_manager()));
create policy audit_insert_own on public.audit_log for insert to authenticated with check ((select private.is_staff()) and user_id = (select auth.uid()));

create policy push_select_own on public.push_subscriptions for select to authenticated using (user_id = (select auth.uid()));
create policy push_insert_own on public.push_subscriptions for insert to authenticated with check (user_id = (select auth.uid()) and (select private.is_staff()));
create policy push_delete_own on public.push_subscriptions for delete to authenticated using (user_id = (select auth.uid()));

create policy reads_select_own on public.notification_reads for select to authenticated using (user_id = (select auth.uid()));
create policy reads_insert_own on public.notification_reads for insert to authenticated with check (user_id = (select auth.uid()));

-- ---------- Least privilege ----------
-- Nothing for anon. Authenticated users get only the verbs that some policy can allow; no DELETE except
-- push subscriptions (payments and loans are never deleted: they are voided or cancelled, and audited).
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant select, insert, update on all tables in schema public to authenticated;
grant delete on public.push_subscriptions to authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon;

revoke all on all functions in schema private from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.my_role(), private.is_staff(), private.is_manager(), private.can_see_route(uuid), private.can_see_client(uuid) to authenticated;

-- The auth service creates users; let it run the trigger that creates their profile.
grant usage on schema private to supabase_auth_admin;
grant execute on function private.handle_new_user() to supabase_auth_admin;
