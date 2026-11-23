-- C.L.A.Y.: run this once in Supabase Dashboard -> SQL Editor (project clay-platform).
-- 1) removes the two test accounts, 2) adds the workflow functions, 3) makes sign-up fields optional.
-- Runs as one transaction: everything applies, or nothing does.
begin;

delete from auth.users where id in ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222');
delete from public.companies where id in ('a1111111-1111-4111-8111-111111111111', 'a2222222-2222-4222-8222-222222222222');

-- C.L.A.Y. workflow: every state change goes through a checked SECURITY DEFINER function,
-- so the rules hold even if someone calls the API directly.

-- Site coordinates are optional (a site can be named before its position is known).
alter table public.sites alter column lat drop not null, alter column lng drop not null;

create sequence if not exists public.cert_number_seq start 1001;
create sequence if not exists public.passport_seq start 1;

-- A lab may only request an open batch through request_batch(); drop the broad insert policy.
drop policy if exists lab_requests_insert on public.lab_requests;
create policy lab_requests_insert_owner on public.lab_requests for insert to authenticated
  with check ((select private.is_verified()) and status = 'pending' and decided_at is null and private.owns_batch(batch_id));

-- ---------- helpers ----------
create or replace function private.km(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
returns double precision language sql immutable set search_path = '' as $$
  select 6371 * 2 * asin(sqrt(power(sin(radians(lat2 - lat1) / 2), 2)
       + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)))
$$;

create or replace function private.plant_of(company uuid, out lat double precision, out lng double precision)
language sql stable security definer set search_path = '' as $$
  select s.lat, s.lng from public.sites s
  where s.company_id = company and s.lat is not null and s.lng is not null
  order by s.created_at limit 1
$$;

create or replace function private.audit(p_action text, p_entity text, p_entity_id text, p_data jsonb default '{}'::jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_log (actor_user_id, company_id, action, entity, entity_id, data)
  values ((select auth.uid()), private.current_company_id(), p_action, p_entity, p_entity_id, coalesce(p_data, '{}'::jsonb))
$$;

create or replace function private.require(ok boolean, code text) returns void
language plpgsql set search_path = '' as $$
begin
  if not coalesce(ok, false) then
    raise exception '%', code using errcode = '42501';
  end if;
end $$;

-- Offer a batch to the n nearest verified labs that haven't been asked yet. Returns how many were asked.
create or replace function private.offer_to_labs(b uuid, n integer) returns integer
language plpgsql security definer set search_path = '' as $$
declare asked integer;
begin
  with src as (
    select s.lat, s.lng from public.batches x join public.sites s on s.id = x.site_id where x.id = b
  ), cand as (
    select c.id,
           case when p.lat is null or src.lat is null then 1e9 else private.km(src.lat, src.lng, p.lat, p.lng) end as d,
           c.created_at
    from public.companies c
    cross join src
    left join lateral private.plant_of(c.id) p on true
    where c.role = 'lab' and c.status = 'verified'
      and not exists (select 1 from public.lab_requests r where r.batch_id = b and r.lab_id = c.id)
    order by d, c.created_at
    limit n
  )
  insert into public.lab_requests (batch_id, lab_id) select b, id from cand;
  get diagnostics asked = row_count;
  return asked;
end $$;

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to anon, authenticated;

-- ---------- oil company ----------
create or replace function public.list_waste(p_waste_type public.waste_type, p_quantity numeric, p_site_name text,
  p_ready_from date default null, p_notes text default null)
returns table (id uuid, public_code text, labs_asked integer)
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.current_company_id(); v_site uuid; v_batch public.batches;
begin
  perform private.require(me is not null, 'not_signed_in');
  perform private.require(private.current_company_role() = 'oil_company', 'wrong_role');
  perform private.require(private.is_verified(), 'not_verified');
  perform private.require(p_quantity > 0 and p_quantity <= 5000, 'bad_quantity');
  perform private.require(length(trim(coalesce(p_site_name, ''))) between 1 and 200, 'bad_site');

  select s.id into v_site from public.sites s where s.company_id = me and lower(s.name) = lower(trim(p_site_name)) limit 1;
  if v_site is null then
    insert into public.sites (company_id, name) values (me, trim(p_site_name)) returning sites.id into v_site;
  end if;

  insert into public.batches (company_id, site_id, waste_type, quantity_t, ready_from, notes)
  values (me, v_site, p_waste_type, p_quantity, coalesce(p_ready_from, current_date), nullif(trim(coalesce(p_notes, '')), ''))
  returning * into v_batch;

  insert into public.tracking_events (batch_id, step, note) values (v_batch.id, 'listed', null);
  id := v_batch.id; public_code := v_batch.public_code;
  labs_asked := private.offer_to_labs(v_batch.id, 3);
  perform private.audit('list_waste', 'batch', v_batch.id::text, jsonb_build_object('code', v_batch.public_code, 'labs_asked', labs_asked));
  return next;
end $$;

-- ---------- lab ----------
create or replace function public.decide_lab_request(p_request uuid, p_accept boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := private.current_company_id(); r public.lab_requests; b public.batches;
begin
  perform private.require(private.current_company_role() = 'lab', 'wrong_role');
  perform private.require(private.is_verified(), 'not_verified');
  select * into r from public.lab_requests x where x.id = p_request and x.lab_id = me for update;
  perform private.require(found and r.status = 'pending', 'request_closed');
  select * into b from public.batches x where x.id = r.batch_id for update;

  if p_accept then
    perform private.require(b.assigned_lab_id is null, 'already_taken');
    update public.lab_requests set status = 'accepted', decided_at = now() where id = r.id;
    update public.lab_requests set status = 'cancelled', decided_at = now()
      where batch_id = b.id and id <> r.id and status = 'pending';
    update public.batches set assigned_lab_id = me, status = 'recycler_found' where id = b.id;
    insert into public.tracking_events (batch_id, step, note)
      values (b.id, 'recycler_found', (select legal_name from public.companies where id = me));
    perform private.audit('accept_request', 'batch', b.id::text, jsonb_build_object('code', b.public_code));
  else
    update public.lab_requests set status = 'declined', decided_at = now() where id = r.id;
    if b.assigned_lab_id is null then perform private.offer_to_labs(b.id, 1); end if;
    perform private.audit('decline_request', 'batch', b.id::text, jsonb_build_object('code', b.public_code));
  end if;
  return b.public_code;
end $$;

-- A lab asks for an open batch it found on "Find waste".
create or replace function public.request_batch(p_batch uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := private.current_company_id(); b public.batches;
begin
  perform private.require(private.current_company_role() = 'lab', 'wrong_role');
  perform private.require(private.is_verified(), 'not_verified');
  select * into b from public.batches x where x.id = p_batch;
  perform private.require(found and b.assigned_lab_id is null and b.status in ('waiting_lab', 'certified'), 'batch_closed');
  insert into public.lab_requests (batch_id, lab_id) values (b.id, me)
    on conflict (batch_id, lab_id) do update set status = 'pending', decided_at = null
    where public.lab_requests.status in ('cancelled', 'declined');
  perform private.audit('request_batch', 'batch', b.id::text, jsonb_build_object('code', b.public_code));
  return b.public_code;
end $$;

create or replace function public.cancel_batch_request(p_batch uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := private.current_company_id(); code text;
begin
  perform private.require(private.current_company_role() = 'lab', 'wrong_role');
  delete from public.lab_requests where batch_id = p_batch and lab_id = me and status = 'pending';
  select public_code into code from public.batches where id = p_batch;
  perform private.audit('cancel_request', 'batch', p_batch::text, jsonb_build_object('code', code));
  return code;
end $$;

create or replace function public.issue_certificate(p_batch uuid, p_oil_before numeric, p_oil_after numeric,
  p_metals public.metals_result, p_treatment public.treatment_kind, p_use public.safe_use)
returns table (cert_number text, disposal boolean, passport_code text)
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.current_company_id(); b public.batches; v_disposal boolean; v_cert text; v_pass text;
begin
  perform private.require(private.current_company_role() = 'lab', 'wrong_role');
  perform private.require(private.is_verified(), 'not_verified');
  perform private.require(private.has_accreditation(), 'not_accredited');
  select * into b from public.batches x where x.id = p_batch for update;
  perform private.require(found and b.assigned_lab_id = me, 'not_your_batch');
  perform private.require(not exists (select 1 from public.certificates c where c.batch_id = b.id), 'already_certified');
  perform private.require(p_oil_before between 0 and 100 and p_oil_after between 0 and 100, 'bad_values');

  v_disposal := p_metals = 'above' or p_use = 'none';
  v_cert := 'CERT-' || nextval('public.cert_number_seq');
  insert into public.certificates (batch_id, lab_id, cert_number, oil_before_pct, oil_after_pct, heavy_metals, treatment, safe_use, signed_by)
  values (b.id, me, v_cert, p_oil_before, p_oil_after, p_metals, p_treatment, case when v_disposal then 'none' else p_use end, (select auth.uid()));
  update public.batches set status = case when v_disposal then 'disposal'::public.batch_status else 'certified'::public.batch_status end,
    oil_content_pct = p_oil_after where id = b.id;
  insert into public.tracking_events (batch_id, step, note) values (b.id, 'lab_tested', v_cert);
  if not v_disposal then
    v_pass := 'CLAY-BP-' || regexp_replace(b.public_code, '^OL-', '');
    insert into public.passports (code, batch_id, status) values (v_pass, b.id, 'waiting_production')
      on conflict (code) do nothing;
  end if;
  perform private.audit('issue_certificate', 'batch', b.id::text, jsonb_build_object('cert', v_cert, 'disposal', v_disposal));
  cert_number := v_cert; disposal := v_disposal; passport_code := v_pass;
  return next;
end $$;

-- The assigned lab moves a certified batch along: on the road -> at the plant -> recycled.
create or replace function public.advance_batch(p_batch uuid, p_truck_loads integer default null, p_note text default null)
returns public.batch_status language plpgsql security definer set search_path = '' as $$
declare me uuid := private.current_company_id(); b public.batches;
  v_next public.batch_status; v_step public.tracking_step;
begin
  perform private.require(private.current_company_role() = 'lab', 'wrong_role');
  perform private.require(private.is_verified(), 'not_verified');
  select * into b from public.batches x where x.id = p_batch for update;
  perform private.require(found and b.assigned_lab_id = me, 'not_your_batch');
  case b.status
    when 'certified' then v_next := 'on_the_road'; v_step := 'on_the_road';
    when 'on_the_road' then v_next := 'at_plant'; v_step := 'at_plant';
    when 'at_plant' then v_next := 'recycled'; v_step := 'recycled';
    else perform private.require(false, 'no_next_step');
  end case;
  update public.batches set status = v_next where id = b.id;
  insert into public.tracking_events (batch_id, step, note, truck_loads)
    values (b.id, v_step, nullif(trim(coalesce(p_note, '')), ''), p_truck_loads);
  if v_next = 'recycled' then update public.passports set status = 'produced' where batch_id = b.id; end if;
  perform private.audit('advance_batch', 'batch', b.id::text, jsonb_build_object('to', v_next));
  return v_next;
end $$;

-- Lab views: test requests and batches at the plant, with the oil company's site name.
create or replace function public.lab_jobs()
returns table (request_id uuid, batch_id uuid, public_code text, waste_type public.waste_type, quantity_t numeric,
  company_name text, site_name text, asked_at timestamptz, kind text, status public.batch_status, has_certificate boolean)
language sql stable security definer set search_path = '' as $$
  select r.id, b.id, b.public_code, b.waste_type, b.quantity_t, c.legal_name, s.name, r.created_at, 'request', b.status, false
  from public.lab_requests r join public.batches b on b.id = r.batch_id
  join public.companies c on c.id = b.company_id join public.sites s on s.id = b.site_id
  where r.lab_id = private.current_company_id() and r.status = 'pending' and b.assigned_lab_id is null
    and private.current_company_role() = 'lab'
  union all
  select null, b.id, b.public_code, b.waste_type, b.quantity_t, c.legal_name, s.name, b.updated_at, 'plant', b.status,
         exists (select 1 from public.certificates x where x.batch_id = b.id)
  from public.batches b join public.companies c on c.id = b.company_id join public.sites s on s.id = b.site_id
  where b.assigned_lab_id = private.current_company_id() and private.current_company_role() = 'lab'
  order by 8 desc
$$;

-- "Find waste": open batches, distance from the lab's plant, approximate position only (~5 km grid).
create or replace function public.marketplace_batches()
returns table (batch_id uuid, public_code text, waste_type public.waste_type, quantity_t numeric, status public.batch_status,
  oil_content_pct numeric, safe_use public.safe_use, site_name text, waste_code text, distance_km double precision,
  approx_lat double precision, approx_lng double precision, requested boolean, plant_lat double precision, plant_lng double precision)
language sql stable security definer set search_path = '' as $$
  with me as (select private.current_company_id() as id), pl as (select * from private.plant_of((select id from me)))
  select b.id, b.public_code, b.waste_type, b.quantity_t, b.status, b.oil_content_pct, ce.safe_use, s.name, b.waste_code,
    case when s.lat is null or pl.lat is null then null else round(private.km(s.lat, s.lng, pl.lat, pl.lng)::numeric, 0)::double precision end,
    case when s.lat is null then null else round((s.lat / 0.05)::numeric) * 0.05 end,
    case when s.lng is null then null else round((s.lng / 0.05)::numeric) * 0.05 end,
    exists (select 1 from public.lab_requests r where r.batch_id = b.id and r.lab_id = (select id from me) and r.status = 'pending'),
    pl.lat, pl.lng
  from public.batches b join public.sites s on s.id = b.site_id
  left join public.certificates ce on ce.batch_id = b.id
  cross join pl
  where private.current_company_role() = 'lab'
    and b.status in ('waiting_lab', 'certified') and b.assigned_lab_id is null
    and (s.lat is null or pl.lat is null or private.km(s.lat, s.lng, pl.lat, pl.lng) <= 100)
  order by 10 nulls last, b.created_at desc
$$;

-- Everything the batch page needs, for anyone allowed to see the batch. Coordinates only for the owner.
create or replace function public.batch_detail(p_batch uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare b public.batches; me uuid := private.current_company_id(); res jsonb; full_view boolean;
begin
  select * into b from public.batches x where x.id = p_batch;
  if not found then return null; end if;
  full_view := private.can_see_batch(b.id);
  -- Labs browsing "Find waste" get a limited view of open batches (no notes, no coordinates).
  if not full_view and not (private.current_company_role() = 'lab' and b.assigned_lab_id is null
                            and b.status in ('waiting_lab', 'certified')) then
    return null;
  end if;
  select jsonb_build_object(
    'id', b.id, 'public_code', b.public_code, 'waste_type', b.waste_type, 'quantity_t', b.quantity_t,
    'status', b.status, 'ready_from', b.ready_from, 'notes', case when full_view then b.notes end,
    'waste_code', b.waste_code, 'created_at', b.created_at, 'limited', not full_view,
    'is_owner', b.company_id = me, 'is_lab', b.assigned_lab_id = me,
    'company', (select legal_name from public.companies where id = b.company_id),
    'site', (select jsonb_build_object('name', s.name,
               'lat', case when b.company_id = me then s.lat end, 'lng', case when b.company_id = me then s.lng end)
             from public.sites s where s.id = b.site_id),
    'lab', (select jsonb_build_object('name', c.legal_name,
               'distance_km', (select round(private.km(s.lat, s.lng, p.lat, p.lng)::numeric, 0)
                               from public.sites s, private.plant_of(c.id) p where s.id = b.site_id and s.lat is not null and p.lat is not null))
            from public.companies c where c.id = b.assigned_lab_id),
    'certificate', (select jsonb_build_object('cert_number', ce.cert_number, 'oil_before_pct', ce.oil_before_pct,
               'oil_after_pct', ce.oil_after_pct, 'legal_limit_pct', ce.legal_limit_pct, 'heavy_metals', ce.heavy_metals,
               'treatment', ce.treatment, 'safe_use', ce.safe_use, 'signed_at', ce.signed_at,
               'signed_by', (select full_name from public.profiles where user_id = ce.signed_by))
            from public.certificates ce where ce.batch_id = b.id and full_view),
    'passport', (select jsonb_build_object('code', pp.code, 'status', pp.status, 'recycled_content_pct', pp.recycled_content_pct,
               'product', (select name_en from public.products where id = pp.product_id))
            from public.passports pp where pp.batch_id = b.id limit 1),
    'events', coalesce((select jsonb_agg(jsonb_build_object('step', e.step, 'at', e.happened_at, 'note', e.note, 'truck_loads', e.truck_loads) order by e.happened_at)
            from public.tracking_events e where e.batch_id = b.id), '[]'::jsonb)
  ) into res;
  return res;
end $$;

-- ---------- builder ----------
create or replace function public.create_quote(p_delivery text, p_email text, p_items jsonb)
returns table (quote_id uuid, maker_emails text[])
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.current_company_id(); q uuid; it jsonb;
begin
  perform private.require(private.current_company_role() = 'builder', 'wrong_role');
  perform private.require(private.is_verified(), 'not_verified');
  perform private.require(length(trim(coalesce(p_delivery, ''))) between 2 and 300, 'bad_delivery');
  perform private.require(p_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$', 'bad_email');
  perform private.require(jsonb_typeof(p_items) = 'array' and jsonb_array_length(p_items) between 1 and 50, 'empty_quote');
  insert into public.quotes (builder_company_id, created_by, delivery_site, email)
    values (me, (select auth.uid()), trim(p_delivery), lower(trim(p_email))) returning id into q;
  for it in select * from jsonb_array_elements(p_items) loop
    perform private.require((it->>'qty')::numeric > 0 and (it->>'qty')::numeric <= 100000, 'bad_qty');
    perform private.require(exists (select 1 from public.products where id = (it->>'product_id')::uuid), 'bad_product');
    insert into public.quote_items (quote_id, product_id, qty) values (q, (it->>'product_id')::uuid, (it->>'qty')::numeric);
  end loop;
  quote_id := q;
  select coalesce(array_agg(distinct u.email), '{}') into maker_emails
  from public.quote_items qi join public.products p on p.id = qi.product_id
  join public.profiles pr on pr.company_id = p.maker_company_id join auth.users u on u.id = pr.user_id
  where qi.quote_id = q;
  perform private.audit('create_quote', 'quote', q::text, jsonb_build_object('items', jsonb_array_length(p_items)));
  return next;
end $$;

-- ---------- public (anon) ----------
create or replace function public.passport_public(p_code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'code', pp.code, 'status', pp.status, 'recycled_content_pct', pp.recycled_content_pct,
    'batch_code', b.public_code, 'waste_type', b.waste_type, 'batch_status', b.status,
    'product', (select jsonb_build_object('id', p.id, 'name_en', p.name_en, 'name_fr', p.name_fr) from public.products p where p.id = pp.product_id),
    'maker', (select legal_name from public.companies where id = b.assigned_lab_id),
    'certificate', (select jsonb_build_object('cert_number', ce.cert_number, 'heavy_metals', ce.heavy_metals,
               'treatment', ce.treatment, 'safe_use', ce.safe_use, 'signed_at', ce.signed_at,
               'lab', (select legal_name from public.companies where id = ce.lab_id))
            from public.certificates ce where ce.batch_id = b.id),
    'events', coalesce((select jsonb_agg(jsonb_build_object('step', e.step, 'at', e.happened_at) order by e.happened_at)
            from public.tracking_events e where e.batch_id = b.id), '[]'::jsonb))
  from public.passports pp join public.batches b on b.id = pp.batch_id
  where pp.code = upper(trim(p_code))
$$;

create or replace function public.impact_stats(p_months integer default 12) returns jsonb
language sql stable security definer set search_path = '' as $$
  with m as (
    select generate_series(date_trunc('month', now()) - make_interval(months => greatest(1, least(p_months, 24)) - 1),
                           date_trunc('month', now()), interval '1 month') as month
  ), rec as (
    select b.id, b.quantity_t, b.waste_type, date_trunc('month', e.happened_at) as month
    from public.batches b join public.tracking_events e on e.batch_id = b.id and e.step = 'recycled'
    where e.happened_at >= (select min(month) from m)
  )
  select jsonb_build_object(
    'months', (select jsonb_agg(jsonb_build_object('month', to_char(m.month, 'YYYY-MM'),
                 'tons', coalesce((select sum(quantity_t) from rec where rec.month = m.month), 0)) order by m.month) from m),
    'total_t', coalesce((select sum(quantity_t) from rec), 0),
    'certified', (select count(*) from public.certificates c where c.safe_use <> 'none' and c.signed_at >= (select min(month) from m)),
    'by_type', (select coalesce(jsonb_object_agg(t, tons), '{}'::jsonb) from (
                 select case when waste_type = 'cuttings_obm' then 'cuttings_obm' when waste_type = 'cuttings_wbm' then 'cuttings_wbm'
                             when waste_type in ('sludge_tank_bottoms', 'sludge_separator') then 'sludge' else 'mud' end as t,
                        sum(quantity_t) as tons from rec group by 1) x),
    'by_use', (select coalesce(jsonb_object_agg(u, tons), '{}'::jsonb) from (
                 select c.safe_use as u, sum(rec.quantity_t) as tons from rec join public.certificates c on c.batch_id = rec.id group by 1) y))
$$;

-- ---------- sign-up: company + profile are created when the email is confirmed ----------
create or replace function private.handle_confirmed_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare md jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb); v_company uuid; v_nif text; v_domain text;
begin
  if new.email_confirmed_at is null or exists (select 1 from public.profiles where user_id = new.id) then
    return new;
  end if;
  if coalesce(md->>'role', '') not in ('oil_company', 'lab', 'builder') then return new; end if;
  v_nif := regexp_replace(coalesce(md->>'nif', ''), '[\s.\-]', '', 'g');
  v_domain := lower(split_part(new.email, '@', 2));
  if v_domain ~ '^(gmail|yahoo|hotmail|outlook|live|icloud|aol|ymail|protonmail|proton|gmx|mail|yandex)\.' then return new; end if;
  begin
    insert into public.companies (legal_name, role, rc_number, nif, phone, email_domain)
    values (trim(md->>'legal_name'), (md->>'role')::public.company_role, trim(md->>'rc_number'), v_nif, trim(md->>'phone'), v_domain)
    returning id into v_company;
    insert into public.profiles (user_id, company_id, full_name) values (new.id, v_company, coalesce(trim(md->>'full_name'), ''));
    insert into public.audit_log (actor_user_id, company_id, action, entity, entity_id)
    values (new.id, v_company, 'signup', 'company', v_company::text);
  exception when others then
    raise warning 'C.L.A.Y. sign-up for % could not create the company: %', new.email, sqlerrm;
  end;
  return new;
end $$;

create trigger on_auth_user_confirmed
  after insert or update of email_confirmed_at on auth.users
  for each row execute function private.handle_confirmed_user();

-- ---------- admin ----------
create or replace function public.admin_companies(p_status public.company_status default null)
returns table (id uuid, legal_name text, role public.company_role, status public.company_status, rc_number text, nif text,
  phone text, email_domain text, called_switchboard boolean, created_at timestamptz, docs integer, docs_pending integer, emails text[])
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require(private.is_admin(), 'not_admin');
  return query
    select c.id, c.legal_name, c.role, c.status, c.rc_number, c.nif, c.phone, c.email_domain, c.called_switchboard, c.created_at,
      (select count(*)::int from public.verification_documents d where d.company_id = c.id),
      (select count(*)::int from public.verification_documents d where d.company_id = c.id and d.status = 'pending'),
      (select coalesce(array_agg(u.email::text), '{}') from public.profiles p join auth.users u on u.id = p.user_id where p.company_id = c.id)
    from public.companies c
    where p_status is null or c.status = p_status
    order by c.created_at desc;
end $$;

create or replace function public.admin_set_company_status(p_company uuid, p_status public.company_status, p_reason text default null)
returns text[] language plpgsql security definer set search_path = '' as $$
declare emails text[];
begin
  perform private.require(private.is_admin(), 'not_admin');
  perform private.require(p_status <> 'rejected' or length(trim(coalesce(p_reason, ''))) > 0, 'reason_required');
  update public.companies set status = p_status,
    rejection_reason = case when p_status = 'rejected' then trim(p_reason) else null end,
    verified_at = case when p_status = 'verified' then now() else verified_at end,
    verified_by = case when p_status = 'verified' then (select auth.uid()) else verified_by end
  where id = p_company;
  perform private.require(found, 'not_found');
  if p_status = 'verified' then
    update public.verification_documents set status = 'approved' where company_id = p_company and status = 'pending';
  end if;
  insert into public.audit_log (actor_user_id, company_id, action, entity, entity_id, data)
  values ((select auth.uid()), p_company, 'set_company_status', 'company', p_company::text,
          jsonb_build_object('status', p_status, 'reason', p_reason));
  select coalesce(array_agg(u.email::text), '{}') into emails from public.profiles p join auth.users u on u.id = p.user_id where p.company_id = p_company;
  return emails;
end $$;

create or replace function public.admin_set_called(p_company uuid, p_called boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require(private.is_admin(), 'not_admin');
  update public.companies set called_switchboard = p_called where id = p_company;
  insert into public.audit_log (actor_user_id, company_id, action, entity, entity_id, data)
  values ((select auth.uid()), p_company, 'set_called', 'company', p_company::text, jsonb_build_object('called', p_called));
end $$;

create or replace function public.admin_set_document_status(p_doc uuid, p_status public.doc_status, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_company uuid;
begin
  perform private.require(private.is_admin(), 'not_admin');
  update public.verification_documents set status = p_status, reviewer_note = nullif(trim(coalesce(p_note, '')), '')
  where id = p_doc returning company_id into v_company;
  perform private.require(found, 'not_found');
  insert into public.audit_log (actor_user_id, company_id, action, entity, entity_id, data)
  values ((select auth.uid()), v_company, 'set_document_status', 'verification_document', p_doc::text,
          jsonb_build_object('status', p_status, 'note', p_note));
end $$;

-- ---------- grants ----------
do $$
declare f text;
begin
  foreach f in array array[
    'list_waste(public.waste_type, numeric, text, date, text)', 'decide_lab_request(uuid, boolean)', 'request_batch(uuid)',
    'cancel_batch_request(uuid)', 'issue_certificate(uuid, numeric, numeric, public.metals_result, public.treatment_kind, public.safe_use)',
    'advance_batch(uuid, integer, text)', 'lab_jobs()', 'marketplace_batches()', 'batch_detail(uuid)',
    'create_quote(text, text, jsonb)', 'admin_companies(public.company_status)',
    'admin_set_company_status(uuid, public.company_status, text)', 'admin_set_called(uuid, boolean)',
    'admin_set_document_status(uuid, public.doc_status, text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['passport_public(text)', 'impact_stats(integer)'] loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
end $$;

-- Storage: admins read every verification document; owners already read their own.
-- (policy verification_docs_read from the security migration covers both)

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

commit;
select (select count(*) from auth.users) as users_left, (select count(*) from public.companies) as companies_left;
