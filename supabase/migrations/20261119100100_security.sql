-- C.L.A.Y. security: helper functions, self-promotion guards, RLS on every table,
-- column grants that hide private fields, storage buckets.
-- Helpers live in schema "private", which the Data API does not expose.

create schema if not exists private;
grant usage on schema private to anon, authenticated;

-- ---------- helpers (security definer, fixed search_path) ----------
create or replace function private.current_company_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.company_id from public.profiles p where p.user_id = (select auth.uid())
$$;

-- "current_role" is a reserved word in Postgres, hence current_company_role().
create or replace function private.current_company_role() returns public.company_role
language sql stable security definer set search_path = '' as $$
  select c.role from public.profiles p join public.companies c on c.id = p.company_id
  where p.user_id = (select auth.uid())
$$;

create or replace function private.is_verified() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select c.status = 'verified' from public.profiles p join public.companies c on c.id = p.company_id
    where p.user_id = (select auth.uid())), false)
$$;

create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.is_admin from public.profiles p where p.user_id = (select auth.uid())), false)
$$;

create or replace function private.has_accreditation() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.verification_documents d
    where d.company_id = private.current_company_id()
      and d.kind = 'algerac_accreditation' and d.status = 'approved')
$$;

create or replace function private.owns_batch(b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.batches x where x.id = b and x.company_id = private.current_company_id())
$$;

create or replace function private.is_assigned_lab(b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.batches x where x.id = b and x.assigned_lab_id = private.current_company_id())
$$;

create or replace function private.owns_site(s uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.sites x where x.id = s and x.company_id = private.current_company_id())
$$;

create or replace function private.owns_quote(q uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.quotes x where x.id = q and x.builder_company_id = private.current_company_id())
$$;

-- A batch is visible to its owner, its assigned lab, any lab it was offered to, and admins.
create or replace function private.can_see_batch(b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_admin()
      or exists (select 1 from public.batches x where x.id = b
                 and private.current_company_id() in (x.company_id, x.assigned_lab_id))
      or exists (select 1 from public.lab_requests r where r.batch_id = b
                 and r.lab_id = private.current_company_id())
$$;

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to anon, authenticated;

-- ---------- guards: nobody promotes themselves ----------
-- auth.uid() is null for SQL run by the platform (migrations, seed, service role), which may change anything.
create or replace function private.guard_companies() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is not null and not private.is_admin() and (
       new.status is distinct from old.status or new.verified_at is distinct from old.verified_at
    or new.verified_by is distinct from old.verified_by or new.rejection_reason is distinct from old.rejection_reason
    or new.called_switchboard is distinct from old.called_switchboard or new.role is distinct from old.role
    or new.nif is distinct from old.nif) then
    raise exception 'Only the C.L.A.Y. team can change a company''s verification fields.' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger guard_companies before update on public.companies
  for each row execute function private.guard_companies();

create or replace function private.guard_profiles() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is not null and not private.is_admin() then
    if tg_op = 'INSERT' and new.is_admin then
      raise exception 'is_admin can only be set by the C.L.A.Y. team.' using errcode = '42501';
    end if;
    if tg_op = 'UPDATE' and (new.is_admin is distinct from old.is_admin
        or new.company_id is distinct from old.company_id or new.user_id is distinct from old.user_id) then
      raise exception 'Only the C.L.A.Y. team can change these profile fields.' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger guard_profiles before insert or update on public.profiles
  for each row execute function private.guard_profiles();

-- audit_log is append-only for everyone.
create or replace function private.audit_append_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'audit_log is append-only.' using errcode = '42501';
end $$;
create trigger audit_append_only before update or delete on public.audit_log
  for each row execute function private.audit_append_only();

-- ---------- Row Level Security: on for every table, default deny ----------
alter table public.companies              enable row level security;
alter table public.profiles               enable row level security;
alter table public.verification_documents enable row level security;
alter table public.sites                  enable row level security;
alter table public.batches                enable row level security;
alter table public.lab_requests           enable row level security;
alter table public.certificates           enable row level security;
alter table public.tracking_events        enable row level security;
alter table public.products               enable row level security;
alter table public.passports              enable row level security;
alter table public.quotes                 enable row level security;
alter table public.quote_items            enable row level security;
alter table public.audit_log              enable row level security;

-- Column grants: hide private columns even where a row is visible.
revoke all on public.companies from anon, authenticated;
grant select (id, legal_name, role, status) on public.companies to anon, authenticated;

revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name) on public.profiles to authenticated;

revoke all on public.verification_documents from anon, authenticated;
grant select, insert on public.verification_documents to authenticated;

revoke all on public.sites from anon, authenticated;
grant select, insert, update on public.sites to authenticated;

revoke all on public.batches from anon, authenticated;
grant select, insert on public.batches to authenticated;
grant update (notes, ready_from, quantity_t, waste_code) on public.batches to authenticated;

revoke all on public.lab_requests from anon, authenticated;
grant select, insert, delete on public.lab_requests to authenticated;

revoke all on public.certificates from anon, authenticated;
grant select, insert on public.certificates to authenticated;

revoke all on public.tracking_events from anon, authenticated;
grant select, insert on public.tracking_events to authenticated;

revoke all on public.products from anon, authenticated;
grant select on public.products to anon, authenticated;
grant insert, update on public.products to authenticated;

revoke all on public.passports from anon, authenticated;
grant select on public.passports to anon, authenticated;

revoke all on public.quotes from anon, authenticated;
grant select, insert on public.quotes to authenticated;

revoke all on public.quote_items from anon, authenticated;
grant select, insert on public.quote_items to authenticated;

revoke all on public.audit_log from anon, authenticated;
grant select on public.audit_log to authenticated;

revoke all on sequence public.batch_code_seq from anon;
grant usage on sequence public.batch_code_seq to authenticated;

-- companies: verified companies' public columns are visible to everyone; your own company and admins see more rows.
create policy companies_select on public.companies for select to anon, authenticated
  using (status = 'verified' or id = (select private.current_company_id()) or (select private.is_admin()));

create policy profiles_select on public.profiles for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy profiles_update_own on public.profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy docs_select on public.verification_documents for select to authenticated
  using (company_id = (select private.current_company_id()) or (select private.is_admin()));
create policy docs_insert_own on public.verification_documents for insert to authenticated
  with check (company_id = (select private.current_company_id()) and status = 'pending' and reviewer_note is null);

create policy sites_select on public.sites for select to authenticated
  using (company_id = (select private.current_company_id()) or (select private.is_admin()));
create policy sites_insert_own on public.sites for insert to authenticated
  with check (company_id = (select private.current_company_id()));
create policy sites_update_own on public.sites for update to authenticated
  using (company_id = (select private.current_company_id()))
  with check (company_id = (select private.current_company_id()));

create policy batches_select on public.batches for select to authenticated
  using (private.can_see_batch(id));
-- Only a VERIFIED oil company can list waste, for its own site, in the starting state.
create policy batches_insert_verified_oil on public.batches for insert to authenticated
  with check (
    company_id = (select private.current_company_id())
    and (select private.current_company_role()) = 'oil_company'
    and (select private.is_verified())
    and private.owns_site(site_id)
    and status = 'waiting_lab' and assigned_lab_id is null);
create policy batches_update_own on public.batches for update to authenticated
  using (company_id = (select private.current_company_id()) and (select private.is_verified()))
  with check (company_id = (select private.current_company_id()));

create policy lab_requests_select on public.lab_requests for select to authenticated
  using (lab_id = (select private.current_company_id()) or private.owns_batch(batch_id) or (select private.is_admin()));
-- A verified lab asks for a batch, or a verified oil company offers its batch to a lab.
create policy lab_requests_insert on public.lab_requests for insert to authenticated
  with check (
    (select private.is_verified()) and status = 'pending' and decided_at is null
    and ((lab_id = (select private.current_company_id()) and (select private.current_company_role()) = 'lab')
         or private.owns_batch(batch_id)));
create policy lab_requests_cancel_own on public.lab_requests for delete to authenticated
  using (lab_id = (select private.current_company_id()) and status = 'pending');

create policy certificates_select on public.certificates for select to authenticated
  using (lab_id = (select private.current_company_id()) or private.owns_batch(batch_id) or (select private.is_admin()));
-- Only a verified, ALGERAC-accredited lab assigned to the batch can issue its certificate.
create policy certificates_insert_accredited on public.certificates for insert to authenticated
  with check (
    lab_id = (select private.current_company_id())
    and (select private.current_company_role()) = 'lab'
    and (select private.is_verified())
    and (select private.has_accreditation())
    and private.is_assigned_lab(batch_id)
    and signed_by = (select auth.uid()));

create policy tracking_select on public.tracking_events for select to authenticated
  using (private.can_see_batch(batch_id));
create policy tracking_insert on public.tracking_events for insert to authenticated
  with check ((select private.is_verified()) and (private.owns_batch(batch_id) or private.is_assigned_lab(batch_id)));

create policy products_select_all on public.products for select to anon, authenticated using (true);
create policy products_insert_maker on public.products for insert to authenticated
  with check (maker_company_id = (select private.current_company_id())
              and (select private.current_company_role()) = 'lab' and (select private.is_verified()));
create policy products_update_maker on public.products for update to authenticated
  using (maker_company_id = (select private.current_company_id()) and (select private.is_verified()))
  with check (maker_company_id = (select private.current_company_id()));

-- passports hold only public fields (code, batch/product link, recycled content).
create policy passports_select_all on public.passports for select to anon, authenticated using (true);

create policy quotes_select on public.quotes for select to authenticated
  using (builder_company_id = (select private.current_company_id()) or (select private.is_admin()));
create policy quotes_insert_verified_builder on public.quotes for insert to authenticated
  with check (builder_company_id = (select private.current_company_id())
              and (select private.current_company_role()) = 'builder'
              and (select private.is_verified())
              and created_by = (select auth.uid()) and status = 'requested');

create policy quote_items_select on public.quote_items for select to authenticated
  using (private.owns_quote(quote_id) or (select private.is_admin()));
create policy quote_items_insert on public.quote_items for insert to authenticated
  with check (private.owns_quote(quote_id));

create policy audit_select_admin on public.audit_log for select to authenticated
  using ((select private.is_admin()));

-- ---------- account summary for the signed-in user ----------
create or replace function public.my_account()
returns table (company_id uuid, legal_name text, role public.company_role, status public.company_status,
               rc_number text, nif text, phone text, email_domain text, rejection_reason text,
               full_name text, is_admin boolean)
language sql stable security definer set search_path = '' as $$
  select c.id, c.legal_name, c.role, c.status, c.rc_number, c.nif, c.phone, c.email_domain, c.rejection_reason,
         p.full_name, p.is_admin
  from public.profiles p join public.companies c on c.id = p.company_id
  where p.user_id = (select auth.uid())
$$;
revoke all on function public.my_account() from public, anon;
grant execute on function public.my_account() to authenticated;

-- ---------- storage ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('verification-docs', 'verification-docs', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png']),
  ('certificates', 'certificates', false, 10485760, array['application/pdf'])
on conflict (id) do nothing;

-- verification-docs: path is company_id/kind/filename. Owners upload and read their own; admins read all.
create policy verification_docs_read on storage.objects for select to authenticated
  using (bucket_id = 'verification-docs'
         and ((storage.foldername(name))[1] = (select private.current_company_id())::text or (select private.is_admin())));
create policy verification_docs_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'verification-docs'
              and (storage.foldername(name))[1] = (select private.current_company_id())::text);
-- certificates: no client policies; the server hands out short-lived signed URLs.
