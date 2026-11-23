import { z } from 'zod';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { loadProducts } from '@/lib/products';
import { AddToQuote } from './AddToQuote';
import '@/styles/shop.css';

export default async function ProductPage({ params }: PageProps<'/[locale]/shop/[productId]'>) {
  const { locale, productId } = await params;
  setRequestLocale(locale);
  if (!z.uuid().safeParse(productId).success) notFound();
  const p = (await loadProducts(locale)).find((x) => x.id === productId);
  if (!p) notFound();
  const t = await getTranslations('shop');
  const tl = await getTranslations('labels');
  const price = p.price == null ? t('onRequest') : t('dzd', { p: new Intl.NumberFormat(locale).format(p.price) });

  return (
    <main className="wrap pg-shop">
      <nav className="tabs" aria-label="Breadcrumb" style={{ border: 0 }}><a href={`/${locale}/shop`}>{t('backShop')}</a></nav>
      <section className="phead">
        <div>
          <p className="over">{tl(`category.${p.category}`)} · {t('by', { maker: p.maker })}</p>
          <h1 className="h1"><span className="ln" data-reveal="glitch">{p.name}</span></h1>
        </div>
        <div className="pside">
          {p.spec ? <p className="lede">{p.spec}</p> : null}
          <p><b>{price}</b> <span className="muted">{t('per', { unit: p.unit })}</span></p>
          <div className="acts">
            <AddToQuote id={p.id} name={p.name} label={t('add')} done={t('added', { name: p.name })} href={`/${locale}/shop#cart`} />
            {p.passport ? <a className="pill k" href={`/${locale}/passport/${p.passport}`}>{t('passport')}</a> : <span className="sample">{t('noPassport')}</span>}
          </div>
        </div>
      </section>
      <div className="visbox" style={{ borderRadius: 14 }}><div className={`vis v-${p.texture}`} style={{ height: 260 }} role="img" aria-label={p.name} /><span className="tag t-g">{t('certified')}</span></div>
    </main>
  );
}
