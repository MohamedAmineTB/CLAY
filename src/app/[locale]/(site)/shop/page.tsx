import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { getAccount } from '@/lib/auth';
import { ShopClient } from './ShopClient';
import { loadProducts } from '@/lib/products';
import '@/styles/shop.css';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('shop');
  return { title: `${t('over')} — C.L.A.Y.` };
}

export default async function ShopPage({ params }: PageProps<'/[locale]/shop'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [products, account] = await Promise.all([loadProducts(locale), getAccount()]);
  return (
    <div className="pg-shop">
      <ShopClient
        locale={locale}
        products={products}
        viewer={account ? { role: account.role, verified: account.status === 'verified', email: account.email } : null}
      />
    </div>
  );
}
