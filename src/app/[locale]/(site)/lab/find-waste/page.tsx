import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { createClient } from '@/lib/supabase/server';
import { failIf } from '@/lib/must';
import { requireArea, PendingBanner } from '@/lib/guards';
import type { BatchStatus } from '@/components/site/ui';
import { LabTabs } from '../LabTabs';
import { MarketClient, type Offer } from './MarketClient';
import '@/styles/marketplace.css';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('market');
  return { title: `${(t.raw('h1') as string[]).join(' ')} — C.L.A.Y.` };
}

export default async function FindWastePage({ params }: PageProps<'/[locale]/lab/find-waste'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { account, panel } = await requireArea(locale, 'lab', `/${locale}/lab/find-waste`);
  if (panel) return panel;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('marketplace_batches');
  failIf('marketplace_batches', error);
  type Raw = { batch_id: string; public_code: string; waste_type: string; quantity_t: number; status: BatchStatus; oil_content_pct: number | null;
    safe_use: string | null; site_name: string; waste_code: string | null; distance_km: number | null; approx_lat: number | null; approx_lng: number | null;
    requested: boolean; plant_lat: number | null; plant_lng: number | null };
  const rows = (data ?? []) as Raw[];
  const offers: Offer[] = rows.map((r) => ({
    id: r.batch_id, code: r.public_code, waste: r.waste_type, qty: Number(r.quantity_t), cert: r.status === 'certified',
    oil: r.oil_content_pct, use: r.safe_use, site: r.site_name, wasteCode: r.waste_code, d: r.distance_km,
    lat: r.approx_lat, lng: r.approx_lng, requested: r.requested,
  }));
  // The plant position comes from the lab's own site (only the lab and admins can read it).
  const { data: plant, error: plantError } = await supabase.from('sites').select('lat, lng').eq('company_id', account.companyId).not('lat', 'is', null).order('created_at').limit(1).maybeSingle();
  failIf('plant site', plantError);

  return (
    <main className="wrap pg-marketplace">
      {account.status !== 'verified' ? <PendingBanner locale={locale} /> : null}
      <LabTabs locale={locale} current="find" />
      <MarketClient locale={locale} verified={account.status === 'verified'} offers={offers} plant={plant?.lat != null && plant?.lng != null ? [plant.lat, plant.lng] : null} />
    </main>
  );
}
