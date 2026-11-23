import { getLocale, getTranslations } from 'next-intl/server';

export default async function NotFound() {
  const t = await getTranslations('common');
  const locale = await getLocale();
  return (
    <main className="wrap">
      <section className="gatep" aria-labelledby="nf">
        <p className="over">404</p>
        <h1 className="h1" id="nf" style={{ fontSize: 'clamp(40px,5vw,64px)' }}>{t('notFoundTitle')}</h1>
        <p className="lede">{t('notFoundText')}</p>
        <div className="acts"><a className="pill f" href={`/${locale}`}>{t('notFoundHome')}</a></div>
      </section>
    </main>
  );
}
