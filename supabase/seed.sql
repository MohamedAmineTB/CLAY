-- C.L.A.Y. demo data: three demo companies (oil company, lab, builder), one shared demo
-- password, and batches at every step of the workflow so each page has something to show.
-- Everything here is sample data. Names end in "Demo" and emails use made-up .dz domains.
-- Safe to run twice: it stops if the demo batches are already there.
--
-- Demo logins (password for all three: clay-demo-2026)
--   ops@petro-demo.dz      oil company  (Petro Demo SPA)
--   lab@labo-demo.dz       lab          (Labo Demo)
--   builder@batir-demo.dz  builder      (Batir Demo SARL)

do $$
declare
  oil  constant uuid := 'a1111111-1111-4111-8111-111111111111';
  lab  constant uuid := 'a2222222-2222-4222-8222-222222222222';
  bld  constant uuid := 'a3333333-3333-4333-8333-333333333333';
  u_oil constant uuid := '11111111-1111-4111-8111-111111111111';
  u_lab constant uuid := '22222222-2222-4222-8222-222222222222';
  u_bld constant uuid := '33333333-3333-4333-8333-333333333333';
  s_md12 constant uuid := 'c0000000-0000-4000-8000-000000000001';
  s_omn4 constant uuid := 'c0000000-0000-4000-8000-000000000002';
  s_plant constant uuid := 'c0000000-0000-4000-8000-000000000003';
  pw text := extensions.crypt('clay-demo-2026', extensions.gen_salt('bf'));
  b uuid[] := array[
    'b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000003',
    'b0000000-0000-4000-8000-000000000004', 'b0000000-0000-4000-8000-000000000005', 'b0000000-0000-4000-8000-000000000006',
    'b0000000-0000-4000-8000-000000000007', 'b0000000-0000-4000-8000-000000000008', 'b0000000-0000-4000-8000-000000000009']::uuid[];
  p uuid[] := array[
    'd0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000002',
    'd0000000-0000-4000-8000-000000000003', 'd0000000-0000-4000-8000-000000000004']::uuid[];
  y int := extract(year from now())::int;
  i int;
begin
  if exists (select 1 from public.batches where id = b[1]) then
    raise notice 'C.L.A.Y. demo data is already there.';
    return;
  end if;

  -- ---------- companies and logins ----------
  insert into public.companies (id, legal_name, role, email_domain, status, verified_at)
  values (oil, 'Petro Demo SPA', 'oil_company', 'petro-demo.dz', 'verified', now()),
         (lab, 'Labo Demo', 'lab', 'labo-demo.dz', 'verified', now()),
         (bld, 'Batir Demo SARL', 'builder', 'batir-demo.dz', 'verified', now())
  on conflict (id) do update set legal_name = excluded.legal_name, status = 'verified',
    verified_at = coalesce(public.companies.verified_at, now());

  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change)
  values
    ('00000000-0000-0000-0000-000000000000', u_oil, 'authenticated', 'authenticated', 'ops@petro-demo.dz', pw, now(),
     '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''),
    ('00000000-0000-0000-0000-000000000000', u_lab, 'authenticated', 'authenticated', 'lab@labo-demo.dz', pw, now(),
     '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''),
    ('00000000-0000-0000-0000-000000000000', u_bld, 'authenticated', 'authenticated', 'builder@batir-demo.dz', pw, now(),
     '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '')
  on conflict (id) do update set encrypted_password = excluded.encrypted_password,
    email_confirmed_at = coalesce(auth.users.email_confirmed_at, now()), updated_at = now();

  insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
  select u.id::text, u.id, jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true), 'email', now(), now()
  from auth.users u
  where u.id in (u_oil, u_lab, u_bld)
    and not exists (select 1 from auth.identities x where x.user_id = u.id and x.provider = 'email');

  insert into public.profiles (user_id, company_id, full_name)
  values (u_oil, oil, 'Demo site manager'), (u_lab, lab, 'Demo lab manager'), (u_bld, bld, 'Demo buyer')
  on conflict (user_id) do update set company_id = excluded.company_id, full_name = excluded.full_name;

  -- The lab's accreditation, so it can sign certificates (no real file behind it).
  insert into public.verification_documents (company_id, kind, storage_path, status, reviewer_note)
  select lab, 'algerac_accreditation', 'demo/algerac-accreditation.pdf', 'approved', 'Demo document'
  where not exists (select 1 from public.verification_documents where company_id = lab and kind = 'algerac_accreditation');

  -- ---------- sites ----------
  insert into public.sites (id, company_id, name, lat, lng) values
    (s_md12, oil, 'Hassi Messaoud, well MD-12', 31.702, 6.071),
    (s_omn4, oil, 'Hassi Messaoud, well OMN-4', 31.588, 5.994),
    (s_plant, lab, 'Labo Demo plant, Ouargla', 31.949, 5.325)
  on conflict (id) do nothing;

  -- ---------- batches ----------
  insert into public.batches (id, company_id, site_id, waste_type, quantity_t, ready_from, notes, status, assigned_lab_id, oil_content_pct, created_at) values
    (b[1], oil, s_md12, 'cuttings_obm',        120, make_date(y, 6, 20),  'Demo batch', 'recycled',    lab, 0.8, make_date(y, 6, 20)),
    (b[2], oil, s_omn4, 'cuttings_wbm',         80, make_date(y, 8, 15),  'Demo batch', 'recycled',    lab, 0.4, make_date(y, 8, 15)),
    (b[3], oil, s_md12, 'drilling_mud',         60, make_date(y, 9, 10),  'Demo batch', 'recycled',    lab, 0.9, make_date(y, 9, 10)),
    (b[4], oil, s_omn4, 'sludge_tank_bottoms',  45, make_date(y, 10, 5),  'Demo batch', 'recycled',    lab, 1.1, make_date(y, 10, 5)),
    (b[5], oil, s_md12, 'cuttings_obm',        150, make_date(y, 10, 25), 'Demo batch', 'recycled',    lab, 0.7, make_date(y, 10, 25)),
    (b[6], oil, s_omn4, 'cuttings_wbm',         95, make_date(y, 11, 20), 'Demo batch', 'at_plant',    lab, 0.5, make_date(y, 11, 20)),
    (b[7], oil, s_md12, 'sludge_separator',     30, make_date(y, 11, 10), 'Demo batch', 'disposal',    lab, 6.5, make_date(y, 11, 10)),
    (b[8], oil, s_md12, 'cuttings_obm',        110, current_date,          'Demo batch', 'waiting_lab', null, null, now() - interval '2 days'),
    (b[9], oil, s_omn4, 'drilling_mud',         70, current_date + 3,      'Demo batch', 'waiting_lab', null, null, now() - interval '1 day');

  -- Tracking: listed -> recycler found -> lab tested -> on the road -> at the plant -> recycled.
  insert into public.tracking_events (batch_id, step, happened_at, note, truck_loads) values
    (b[1], 'listed', make_date(y, 6, 20), null, null), (b[1], 'recycler_found', make_date(y, 6, 22), 'Labo Demo', null),
    (b[1], 'lab_tested', make_date(y, 7, 2), null, null), (b[1], 'on_the_road', make_date(y, 7, 10), null, 6),
    (b[1], 'at_plant', make_date(y, 7, 12), null, null), (b[1], 'recycled', make_date(y, 7, 28), null, null),
    (b[2], 'listed', make_date(y, 8, 15), null, null), (b[2], 'recycler_found', make_date(y, 8, 18), 'Labo Demo', null),
    (b[2], 'lab_tested', make_date(y, 8, 29), null, null), (b[2], 'on_the_road', make_date(y, 9, 4), null, 4),
    (b[2], 'at_plant', make_date(y, 9, 6), null, null), (b[2], 'recycled', make_date(y, 9, 20), null, null),
    (b[3], 'listed', make_date(y, 9, 10), null, null), (b[3], 'recycler_found', make_date(y, 9, 12), 'Labo Demo', null),
    (b[3], 'lab_tested', make_date(y, 9, 24), null, null), (b[3], 'on_the_road', make_date(y, 10, 2), null, 3),
    (b[3], 'at_plant', make_date(y, 10, 3), null, null), (b[3], 'recycled', make_date(y, 10, 18), null, null),
    (b[4], 'listed', make_date(y, 10, 5), null, null), (b[4], 'recycler_found', make_date(y, 10, 8), 'Labo Demo', null),
    (b[4], 'lab_tested', make_date(y, 10, 20), null, null), (b[4], 'on_the_road', make_date(y, 10, 28), null, 3),
    (b[4], 'at_plant', make_date(y, 10, 29), null, null), (b[4], 'recycled', make_date(y, 11, 14), null, null),
    (b[5], 'listed', make_date(y, 10, 25), null, null), (b[5], 'recycler_found', make_date(y, 10, 27), 'Labo Demo', null),
    (b[5], 'lab_tested', make_date(y, 11, 8), null, null), (b[5], 'on_the_road', make_date(y, 11, 18), null, 8),
    (b[5], 'at_plant', make_date(y, 11, 20), null, null), (b[5], 'recycled', make_date(y, 12, 8), null, null),
    (b[6], 'listed', make_date(y, 11, 20), null, null), (b[6], 'recycler_found', make_date(y, 11, 22), 'Labo Demo', null),
    (b[6], 'lab_tested', make_date(y, 11, 30), null, null), (b[6], 'on_the_road', make_date(y, 12, 5), null, 5),
    (b[6], 'at_plant', make_date(y, 12, 9), null, null),
    (b[7], 'listed', make_date(y, 11, 10), null, null), (b[7], 'recycler_found', make_date(y, 11, 12), 'Labo Demo', null),
    (b[7], 'lab_tested', make_date(y, 11, 20), null, null),
    (b[8], 'listed', now() - interval '2 days', null, null),
    (b[9], 'listed', now() - interval '1 day', null, null);

  insert into public.lab_requests (batch_id, lab_id, status, decided_at, created_at) values
    (b[1], lab, 'accepted', make_date(y, 6, 22), make_date(y, 6, 20)), (b[2], lab, 'accepted', make_date(y, 8, 18), make_date(y, 8, 15)),
    (b[3], lab, 'accepted', make_date(y, 9, 12), make_date(y, 9, 10)), (b[4], lab, 'accepted', make_date(y, 10, 8), make_date(y, 10, 5)),
    (b[5], lab, 'accepted', make_date(y, 10, 27), make_date(y, 10, 25)), (b[6], lab, 'accepted', make_date(y, 11, 22), make_date(y, 11, 20)),
    (b[7], lab, 'accepted', make_date(y, 11, 12), make_date(y, 11, 10)), (b[8], lab, 'pending', null, now() - interval '2 days');

  -- Certificates (oil content before and after treatment, in %).
  insert into public.certificates (batch_id, lab_id, cert_number, oil_before_pct, oil_after_pct, heavy_metals, treatment, safe_use, signed_by, signed_at)
  select x.batch, lab, 'CERT-' || nextval('public.cert_number_seq'), x.before, x.after, x.metals::public.metals_result,
         x.treat::public.treatment_kind, x.use_::public.safe_use, u_lab, x.at
  from (values
    (b[1], 9.4, 0.8, 'within', 'thermal_desorption', 'bricks',    make_date(y, 7, 2)),
    (b[2], 3.1, 0.4, 'within', 'solidification',     'paving',    make_date(y, 8, 29)),
    (b[3], 7.2, 0.9, 'within', 'thermal_desorption', 'road_base', make_date(y, 9, 24)),
    (b[4], 12.5, 1.1, 'within', 'bioremediation',    'blocks',    make_date(y, 10, 20)),
    (b[5], 10.1, 0.7, 'within', 'thermal_desorption', 'bricks',   make_date(y, 11, 8)),
    (b[6], 2.8, 0.5, 'within', 'solidification',     'blocks',    make_date(y, 11, 30)),
    (b[7], 14.0, 6.5, 'above', 'thermal_desorption', 'none',      make_date(y, 11, 20))
  ) as x(batch, before, after, metals, treat, use_, at)
  order by x.at;

  -- Products the lab makes from those batches.
  insert into public.products (id, maker_company_id, category, name_en, name_fr, spec_en, spec_fr, unit, price_dzd, waste_t_per_unit, texture, source_batch_id) values
    (p[1], lab, 'brick', 'Fired clay brick', 'Brique en terre cuite',
     'Solid brick, 22 × 10.5 × 6 cm. Made with treated drill cuttings.', 'Brique pleine, 22 × 10,5 × 6 cm. Fabriquée avec des déblais traités.',
     '1,000 bricks', 18000, 0.6, 'brick', b[5]),
    (p[2], lab, 'block', 'Hollow concrete block', 'Parpaing creux',
     '20 × 20 × 40 cm block. Made with treated oily sludge.', 'Parpaing 20 × 20 × 40 cm. Fabriqué avec des boues huileuses traitées.',
     '100 blocks', 9500, 0.35, 'block', b[4]),
    (p[3], lab, 'pave', 'Paving stone', 'Pavé autobloquant',
     '6 cm interlocking paver for yards and walkways.', 'Pavé de 6 cm pour cours et allées.',
     '1 m²', 1400, 0.04, 'pave', b[2]),
    (p[4], lab, 'road', 'Road base', 'Grave routière',
     'Graded base layer for site roads.', 'Couche de base pour pistes de chantier.',
     '1 tonne', null, 0.3, 'road', b[3]);

  -- Product passports for every batch that became a product.
  insert into public.passports (code, batch_id, product_id, recycled_content_pct, status)
  select 'CLAY-BP-' || regexp_replace(bt.public_code, '^OL-', ''), bt.id, x.prod, x.pct,
         case when bt.status = 'recycled' then 'produced' else 'waiting_production' end
  from (values (b[1], p[1], 30.0), (b[2], p[3], 25.0), (b[3], p[4], 40.0), (b[4], p[2], 20.0), (b[5], p[1], 30.0), (b[6], null::uuid, null::numeric))
    as x(batch, prod, pct)
  join public.batches bt on bt.id = x.batch;
end $$;
