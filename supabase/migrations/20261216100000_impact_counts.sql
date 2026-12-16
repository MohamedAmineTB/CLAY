-- Impact page: two more counts that come straight from tracked batches, so the page
-- shows no placeholders. recycled_batches = batches recycled in the period;
-- in_progress_t = tons a lab has taken on that are not recycled yet.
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
    'recycled_batches', (select count(distinct id) from rec),
    'in_progress_t', coalesce((select sum(b.quantity_t) from public.batches b
                       where b.assigned_lab_id is not null and b.status in ('recycler_found', 'certified', 'on_the_road', 'at_plant')), 0),
    'by_type', (select coalesce(jsonb_object_agg(t, tons), '{}'::jsonb) from (
                 select case when waste_type = 'cuttings_obm' then 'cuttings_obm' when waste_type = 'cuttings_wbm' then 'cuttings_wbm'
                             when waste_type in ('sludge_tank_bottoms', 'sludge_separator') then 'sludge' else 'mud' end as t,
                        sum(quantity_t) as tons from rec group by 1) x),
    'by_use', (select coalesce(jsonb_object_agg(u, tons), '{}'::jsonb) from (
                 select c.safe_use as u, sum(rec.quantity_t) as tons from rec join public.certificates c on c.batch_id = rec.id group by 1) y))
$$;
revoke all on function public.impact_stats(integer) from public;
grant execute on function public.impact_stats(integer) to anon, authenticated;
