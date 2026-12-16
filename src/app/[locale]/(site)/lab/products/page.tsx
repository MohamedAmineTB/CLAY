import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { createClient } from '@/lib/supabase/server';
import { failIf } from '@/lib/must';
import { requireArea, PendingBanner } from '@/lib/guards';
import { LabTabs } from '../LabTabs';
import { ProductsClient, type MyProduct, type CertBatch } from './ProductsClient';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('products');
  return { title: `${t('h1')} — C.L.A.Y.` };
}

export default async function LabProductsPage({ params }: PageProps<'/[locale]/lab/products'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { account, panel } = await requireArea(locale, 'lab', `/${locale}/lab/products`);
  if (panel) return panel;

  const supabase = await createClient();
  const [{ data: prods, error: e1 }, { data: batches, error: e2 }] = await Promise.all([
    supabase.from('products').select('id, category, name_en, name_fr, unit, price_dzd, source_batch_id, batches(public_code)')
      .eq('maker_company_id', account.companyId).order('created_at', { ascending: false }),
    supabase.from('batches').select('id, public_code').eq('assigned_lab_id', account.companyId)
      .in('status', ['certified', 'on_the_road', 'at_plant', 'recycled']).order('created_at', { ascending: false }),
  ]);
  failIf('products', e1, e2);
  type Raw = { id: string; category: string; name_en: string; name_fr: string; unit: string; price_dzd: number | null; batches: { public_code: string } | null };
  const products: MyProduct[] = ((prods ?? []) as unknown as Raw[]).map((p) => ({
    id: p.id, category: p.category, name: locale === 'fr' ? p.name_fr : p.name_en, unit: p.unit,
    price: p.price_dzd == null ? null : Number(p.price_dzd), batch: p.batches?.public_code ?? null,
  }));

  return (
    <main className="wrap">
      {account.status !== 'verified' ? <PendingBanner locale={locale} /> : null}
      <LabTabs locale={locale} current="products" />
      <ProductsClient org={account.org} verified={account.status === 'verified'} products={products} batches={(batches ?? []) as CertBatch[]} />
    </main>
  );
}
