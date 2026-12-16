import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { createClient } from '@/lib/supabase/server';
import { must } from '@/lib/must';
import { ImpactClient, type Stats } from './ImpactClient';
import '@/styles/impact.css';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('impact');
  return { title: `Impact — C.L.A.Y.`, description: t('lede') };
}

export default async function ImpactPage({ params }: PageProps<'/[locale]/impact'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const supabase = await createClient();
  const [a, b] = await Promise.all([supabase.rpc('impact_stats', { p_months: 12 }), supabase.rpc('impact_stats', { p_months: 6 })]);
  // A failed read shows the error page instead of a page full of zeros.
  const s12 = must<Stats>(a, 'impact_stats'), s6 = must<Stats>(b, 'impact_stats');
  return (
    <div className="pg-impact">
      <ImpactClient locale={locale} s12={s12} s6={s6} />
    </div>
  );
}
