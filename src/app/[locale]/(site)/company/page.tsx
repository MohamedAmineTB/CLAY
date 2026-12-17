import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { createClient } from '@/lib/supabase/server';
import { failIf } from '@/lib/must';
import { requireArea, PendingBanner } from '@/lib/guards';
import type { BatchStatus } from '@/components/site/ui';
import { CompanyClient, type CompanyRow } from './CompanyClient';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('company');
  return { title: `${t('h1')} — C.L.A.Y.` };
}

export default async function CompanyPage({ params }: PageProps<'/[locale]/company'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { account, panel } = await requireArea(locale, 'company', `/${locale}/company`);
  if (panel) return panel;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('batches')
    .select('id, public_code, waste_type, quantity_t, status, created_at, sites(name), certificates(safe_use)')
    .eq('company_id', account.companyId)
    .order('created_at', { ascending: false })
    .limit(500);
  failIf('batches', error);

  type Raw = { id: string; public_code: string; waste_type: string; quantity_t: number; status: BatchStatus;
    sites: { name: string } | null; certificates: { safe_use: string } | { safe_use: string }[] | null };
  const rows: CompanyRow[] = ((data ?? []) as unknown as Raw[]).map((b) => {
    const cert = Array.isArray(b.certificates) ? b.certificates[0] : b.certificates;
    return { id: b.id, code: b.public_code, waste: b.waste_type, qty: Number(b.quantity_t), site: b.sites?.name ?? '', status: b.status, use: cert?.safe_use ?? null };
  });

  return (
    <main className="wrap">
      {account.status !== 'verified' ? <PendingBanner locale={locale} /> : null}
      <CompanyClient locale={locale} org={account.org} verified={account.status === 'verified'} rows={rows} />
    </main>
  );
}
