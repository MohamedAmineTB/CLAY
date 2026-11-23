import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { createClient } from '@/lib/supabase/server';
import { ImpactClient, type Stats } from './ImpactClient';
import '@/styles/impact.css';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('impact');
  return { title: `Impact — C.L.A.Y.`, description: t('lede') };
}

const EMPTY: Stats = { months: [], total_t: 0, certified: 0, by_type: {}, by_use: {} };

export default async function ImpactPage({ params }: PageProps<'/[locale]/impact'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const supabase = await createClient();
  const [a, b] = await Promise.all([supabase.rpc('impact_stats', { p_months: 12 }), supabase.rpc('impact_stats', { p_months: 6 })]);
  return (
    <div className="pg-impact">
      <ImpactClient locale={locale} s12={(a.data as Stats | null) ?? EMPTY} s6={(b.data as Stats | null) ?? EMPTY} />
    </div>
  );
}
