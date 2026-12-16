import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { createClient } from '@/lib/supabase/server';
import { failIf } from '@/lib/must';
import { requireArea, PendingBanner } from '@/lib/guards';
import type { BatchStatus } from '@/components/site/ui';
import { LabTabs } from './LabTabs';
import { LabClient, type Job } from './LabClient';
import '@/styles/lab.css';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('lab');
  return { title: `${t('h1')} — C.L.A.Y.` };
}

export default async function LabPage({ params }: PageProps<'/[locale]/lab'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { account, panel } = await requireArea(locale, 'lab', `/${locale}/lab`);
  if (panel) return panel;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('lab_jobs');
  failIf('lab_jobs', error);
  type Raw = { request_id: string | null; batch_id: string; public_code: string; waste_type: string; quantity_t: number;
    company_name: string; site_name: string; asked_at: string; kind: 'request' | 'plant'; status: BatchStatus; has_certificate: boolean };
  const now = new Date().getTime();
  const jobs: Job[] = ((data ?? []) as Raw[]).map((r) => ({
    requestId: r.request_id, batchId: r.batch_id, code: r.public_code, waste: r.waste_type, qty: Number(r.quantity_t),
    from: `${r.company_name} · ${r.site_name}`, askedDays: Math.max(0, Math.floor((now - new Date(r.asked_at).getTime()) / 86_400_000)), kind: r.kind, status: r.status, hasCert: r.has_certificate,
  }));
  const { data: acc, error: accError } = await supabase.from('verification_documents').select('id').eq('company_id', account.companyId).eq('kind', 'algerac_accreditation').eq('status', 'approved').limit(1);
  failIf('accreditation', accError);

  return (
    <main className="wrap pg-lab">
      {account.status !== 'verified' ? <PendingBanner locale={locale} /> : null}
      <LabTabs locale={locale} current="jobs" />
      <LabClient locale={locale} org={account.org} verified={account.status === 'verified'} accredited={(acc ?? []).length > 0} jobs={jobs} />
    </main>
  );
}
