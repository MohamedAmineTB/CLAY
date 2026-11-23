-- Hackathon sign-up: only email, password, account type and company name are required.
-- Verification fields stay, but are optional and can be added later from the account page.
-- A company is "Not verified" (status = pending) until an admin approves it.

alter table public.companies
  alter column rc_number drop not null,
  alter column nif drop not null,
  alter column phone drop not null,
  add column if not exists nis text,
  add column if not exists algerac_number text;

alter table public.companies drop constraint if exists companies_rc_number_check;
alter table public.companies add constraint companies_rc_number_check check (rc_number is null or length(rc_number) >= 6);
alter table public.companies drop constraint if exists companies_nif_check;
alter table public.companies add constraint companies_nif_check check (nif is null or nif ~ '^[0-9]{15}([0-9]{5})?$');
alter table public.companies add constraint companies_nis_check check (nis is null or nis ~ '^[0-9]{15}$');
alter table public.companies add constraint companies_algerac_check check (algerac_number is null or length(algerac_number) between 3 and 40);

-- Owners may fill in these optional details themselves; status/role/verification stay admin-only
-- (column grants + private.guard_companies trigger).
grant update (rc_number, nif, nis, phone, algerac_number) on public.companies to authenticated;
create policy companies_update_own_details on public.companies for update to authenticated
  using (id = (select private.current_company_id()))
  with check (id = (select private.current_company_id()));

-- Guard: status, role and verification fields are admin-only. Identity details (RC, NIF, NIS,
-- ALGERAC number) can be edited by the owner only while the company is NOT verified, so a verified
-- company cannot swap its checked identity afterwards.
create or replace function private.guard_companies() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or private.is_admin() then return new; end if;
  if new.status is distinct from old.status or new.verified_at is distinct from old.verified_at
    or new.verified_by is distinct from old.verified_by or new.rejection_reason is distinct from old.rejection_reason
    or new.called_switchboard is distinct from old.called_switchboard or new.role is distinct from old.role
    or new.legal_name is distinct from old.legal_name or new.email_domain is distinct from old.email_domain then
    raise exception 'admin_only' using errcode = '42501';
  end if;
  if old.status = 'verified' and (new.rc_number is distinct from old.rc_number or new.nif is distinct from old.nif
    or new.nis is distinct from old.nis or new.algerac_number is distinct from old.algerac_number) then
    raise exception 'verified_locked' using errcode = '42501';
  end if;
  return new;
end $$;

-- Uploads: 5 MB, PDF/JPG/PNG only.
update storage.buckets set file_size_limit = 5242880, allowed_mime_types = array['application/pdf', 'image/jpeg', 'image/png']
where id = 'verification-docs';

drop function if exists public.my_account();
create function public.my_account()
returns table (company_id uuid, legal_name text, role public.company_role, status public.company_status,
               rc_number text, nif text, nis text, algerac_number text, phone text, email_domain text,
               rejection_reason text, full_name text, is_admin boolean)
language sql stable security definer set search_path = '' as $$
  select c.id, c.legal_name, c.role, c.status, c.rc_number, c.nif, c.nis, c.algerac_number, c.phone, c.email_domain,
         c.rejection_reason, p.full_name, p.is_admin
  from public.profiles p join public.companies c on c.id = p.company_id
  where p.user_id = (select auth.uid())
$$;
revoke all on function public.my_account() from public, anon;
grant execute on function public.my_account() to authenticated;

-- Sign-up trigger: optional fields may be empty; invalid optional values are dropped, not fatal.
create or replace function private.handle_confirmed_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare md jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb); v_company uuid;
  v_nif text; v_nis text; v_rc text; v_alg text; v_name text;
begin
  if new.email_confirmed_at is null or exists (select 1 from public.profiles where user_id = new.id) then
    return new;
  end if;
  if coalesce(md->>'role', '') not in ('oil_company', 'lab', 'builder') then return new; end if;
  v_name := left(trim(coalesce(md->>'legal_name', '')), 200);
  if v_name = '' then return new; end if;
  v_nif := nullif(regexp_replace(coalesce(md->>'nif', ''), '[\s.\-]', '', 'g'), '');
  if v_nif is not null and (v_nif !~ '^[0-9]{15}([0-9]{5})?$' or exists (select 1 from public.companies where nif = v_nif)) then v_nif := null; end if;
  v_nis := nullif(regexp_replace(coalesce(md->>'nis', ''), '[\s.\-]', '', 'g'), '');
  if v_nis is not null and v_nis !~ '^[0-9]{15}$' then v_nis := null; end if;
  v_rc := nullif(left(trim(coalesce(md->>'rc_number', '')), 40), '');
  if v_rc is not null and length(v_rc) < 6 then v_rc := null; end if;
  v_alg := nullif(left(trim(coalesce(md->>'algerac_number', '')), 40), '');
  if v_alg is not null and length(v_alg) < 3 then v_alg := null; end if;
  begin
    insert into public.companies (legal_name, role, rc_number, nif, nis, algerac_number, phone, email_domain)
    values (v_name, (md->>'role')::public.company_role, v_rc, v_nif, v_nis, v_alg,
            nullif(left(trim(coalesce(md->>'phone', '')), 40), ''), lower(split_part(new.email, '@', 2)))
    returning id into v_company;
    insert into public.profiles (user_id, company_id, full_name) values (new.id, v_company, '');
    insert into public.audit_log (actor_user_id, company_id, action, entity, entity_id)
    values (new.id, v_company, 'signup', 'company', v_company::text);
  exception when others then
    raise warning 'C.L.A.Y. sign-up could not create the company: %', sqlstate;
  end;
  return new;
end $$;

-- Admin list shows the new fields too.
drop function if exists public.admin_companies(public.company_status);
create function public.admin_companies(p_status public.company_status default null)
returns table (id uuid, legal_name text, role public.company_role, status public.company_status, rc_number text, nif text,
  nis text, algerac_number text, phone text, email_domain text, called_switchboard boolean, created_at timestamptz,
  docs integer, docs_pending integer, emails text[])
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require(private.is_admin(), 'not_admin');
  return query
    select c.id, c.legal_name, c.role, c.status, c.rc_number, c.nif, c.nis, c.algerac_number, c.phone, c.email_domain,
      c.called_switchboard, c.created_at,
      (select count(*)::int from public.verification_documents d where d.company_id = c.id),
      (select count(*)::int from public.verification_documents d where d.company_id = c.id and d.status = 'pending'),
      (select coalesce(array_agg(u.email::text), '{}') from public.profiles p join auth.users u on u.id = p.user_id where p.company_id = c.id)
    from public.companies c
    where p_status is null or c.status = p_status
    order by c.created_at desc;
end $$;
revoke all on function public.admin_companies(public.company_status) from public, anon;
grant execute on function public.admin_companies(public.company_status) to authenticated;
