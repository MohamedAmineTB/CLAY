-- C.L.A.Y. core schema: enums, tables, foreign keys, indexes, updated_at triggers.

create extension if not exists pgcrypto with schema extensions;

create type public.company_role   as enum ('oil_company', 'lab', 'builder');
create type public.company_status as enum ('pending', 'verified', 'rejected', 'suspended');
create type public.doc_kind       as enum ('rc_extract', 'tax_card', 'authorization_letter', 'algerac_accreditation', 'environmental_permit');
create type public.doc_status     as enum ('pending', 'approved', 'rejected');
create type public.waste_type     as enum ('cuttings_obm', 'cuttings_wbm', 'drilling_mud', 'sludge_tank_bottoms', 'sludge_separator');
create type public.batch_status   as enum ('waiting_lab', 'certified', 'recycler_found', 'on_the_road', 'at_plant', 'recycled', 'disposal');
create type public.request_status as enum ('pending', 'accepted', 'declined', 'cancelled');
create type public.metals_result  as enum ('within', 'above');
create type public.treatment_kind as enum ('thermal_desorption', 'solidification', 'bioremediation');
create type public.safe_use       as enum ('bricks', 'blocks', 'paving', 'road_base', 'none');
create type public.tracking_step  as enum ('listed', 'lab_tested', 'recycler_found', 'on_the_road', 'at_plant', 'recycled');
create type public.product_category as enum ('brick', 'block', 'pave', 'road');
create type public.product_texture  as enum ('brick', 'block', 'pave', 'road', 'hollow', 'kerb');
create type public.quote_status   as enum ('requested', 'answered', 'cancelled');

create or replace function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  legal_name text not null check (length(trim(legal_name)) > 0),
  role public.company_role not null,
  rc_number text not null check (length(rc_number) >= 6),
  nif text not null unique check (nif ~ '^[0-9]{15}([0-9]{5})?$'),
  phone text not null,
  email_domain text not null,
  status public.company_status not null default 'pending',
  rejection_reason text,
  called_switchboard boolean not null default false,
  verified_at timestamptz,
  verified_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index companies_status_idx on public.companies (status);
create index companies_role_idx on public.companies (role);
create index companies_verified_by_idx on public.companies (verified_by);

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  full_name text not null default '',
  is_admin boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index profiles_company_idx on public.profiles (company_id);

create table public.verification_documents (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  kind public.doc_kind not null,
  storage_path text not null,
  status public.doc_status not null default 'pending',
  reviewer_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index verification_documents_company_idx on public.verification_documents (company_id);
create index verification_documents_status_idx on public.verification_documents (status);

-- Site coordinates are private: only the owning company (and admins) can read them.
create table public.sites (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  name text not null,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index sites_company_idx on public.sites (company_id);

create sequence public.batch_code_seq start 2490;

create table public.batches (
  id uuid primary key default gen_random_uuid(),
  public_code text not null unique default ('OL-' || nextval('public.batch_code_seq')),
  company_id uuid not null references public.companies (id) on delete cascade,
  site_id uuid not null references public.sites (id) on delete restrict,
  waste_type public.waste_type not null,
  quantity_t numeric(10, 1) not null check (quantity_t > 0 and quantity_t <= 100000),
  ready_from date not null default current_date,
  notes text,
  waste_code text,
  oil_content_pct numeric(5, 2) check (oil_content_pct between 0 and 100),
  status public.batch_status not null default 'waiting_lab',
  assigned_lab_id uuid references public.companies (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index batches_company_idx on public.batches (company_id);
create index batches_site_idx on public.batches (site_id);
create index batches_status_idx on public.batches (status);
create index batches_assigned_lab_idx on public.batches (assigned_lab_id);

create table public.lab_requests (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.batches (id) on delete cascade,
  lab_id uuid not null references public.companies (id) on delete cascade,
  status public.request_status not null default 'pending',
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (batch_id, lab_id)
);
create index lab_requests_lab_idx on public.lab_requests (lab_id);
create index lab_requests_status_idx on public.lab_requests (status);

create table public.certificates (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null unique references public.batches (id) on delete cascade,
  lab_id uuid not null references public.companies (id) on delete restrict,
  cert_number text not null unique,
  oil_before_pct numeric(5, 2) not null check (oil_before_pct between 0 and 100),
  oil_after_pct numeric(5, 2) not null check (oil_after_pct between 0 and 100),
  legal_limit_pct numeric(5, 2),  -- placeholder until the Algerian limit is confirmed
  heavy_metals public.metals_result not null,
  treatment public.treatment_kind not null,
  safe_use public.safe_use not null,
  signed_by uuid references auth.users (id) on delete set null,
  signed_at timestamptz not null default now(),
  pdf_path text,
  created_at timestamptz not null default now()
);
create index certificates_lab_idx on public.certificates (lab_id);
create index certificates_signed_by_idx on public.certificates (signed_by);

create table public.tracking_events (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.batches (id) on delete cascade,
  step public.tracking_step not null,
  happened_at timestamptz not null default now(),
  note text,
  truck_loads integer check (truck_loads >= 0),
  created_at timestamptz not null default now()
);
create index tracking_events_batch_idx on public.tracking_events (batch_id);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  maker_company_id uuid not null references public.companies (id) on delete cascade,
  category public.product_category not null,
  name_en text not null,
  name_fr text not null,
  spec_en text not null default '',
  spec_fr text not null default '',
  unit text not null,
  price_dzd numeric(12, 2) check (price_dzd >= 0),  -- null = "Price on request"
  waste_t_per_unit numeric(10, 4) not null default 0,
  texture public.product_texture not null,
  source_batch_id uuid references public.batches (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index products_maker_idx on public.products (maker_company_id);
create index products_category_idx on public.products (category);
create index products_source_batch_idx on public.products (source_batch_id);

create table public.passports (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  batch_id uuid not null references public.batches (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  recycled_content_pct numeric(5, 2) check (recycled_content_pct between 0 and 100),
  status text not null default 'active',
  created_at timestamptz not null default now()
);
create index passports_batch_idx on public.passports (batch_id);
create index passports_product_idx on public.passports (product_id);

create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  builder_company_id uuid not null references public.companies (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  delivery_site text not null,
  email text not null,
  status public.quote_status not null default 'requested',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index quotes_builder_idx on public.quotes (builder_company_id);
create index quotes_created_by_idx on public.quotes (created_by);
create index quotes_status_idx on public.quotes (status);

create table public.quote_items (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references public.quotes (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete restrict,
  qty numeric(12, 2) not null check (qty > 0)
);
create index quote_items_quote_idx on public.quote_items (quote_id);
create index quote_items_product_idx on public.quote_items (product_id);

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_user_id uuid references auth.users (id) on delete set null,
  company_id uuid references public.companies (id) on delete set null,
  action text not null,
  entity text not null,
  entity_id text,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_actor_idx on public.audit_log (actor_user_id);
create index audit_log_company_idx on public.audit_log (company_id);

do $$
declare t text;
begin
  foreach t in array array['companies','profiles','verification_documents','sites','batches','lab_requests','products','quotes'] loop
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
  end loop;
end $$;
