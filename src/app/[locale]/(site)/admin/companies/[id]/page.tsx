import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { createClient } from '@/lib/supabase/server';
import { failIf } from '@/lib/must';
import { requireArea } from '@/lib/guards';
import { AdminCompanyClient, type AdminCompany, type AdminDoc } from './AdminCompanyClient';

export const metadata: Metadata = { title: 'Company check — C.L.A.Y.', robots: { index: false } };

export default async function AdminCompanyPage({ params }: PageProps<'/[locale]/admin/companies/[id]'>) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const { panel } = await requireArea(locale, 'admin', `/${locale}/admin/companies/${id}`);
  if (panel) return panel;
  if (!z.uuid().safeParse(id).success) notFound();
  const t = await getTranslations('adminP');

  const supabase = await createClient();
  const [{ data: list, error: e1 }, { data: docs, error: e2 }] = await Promise.all([
    supabase.rpc('admin_companies', { p_status: null }),
    supabase.from('verification_documents').select('id, kind, status, reviewer_note, created_at').eq('company_id', id).order('created_at', { ascending: false }),
  ]);
  failIf('admin company', e1, e2);
  const c = ((list ?? []) as AdminCompany[]).find((x) => x.id === id);
  if (!c) notFound();

  return (
    <main className="wrap">
      <nav className="tabs" aria-label="Breadcrumb" style={{ border: 0 }}><a href={`/${locale}/admin`}>{t('back')}</a></nav>
      <AdminCompanyClient locale={locale} c={c} docs={(docs ?? []) as AdminDoc[]} />
    </main>
  );
}
