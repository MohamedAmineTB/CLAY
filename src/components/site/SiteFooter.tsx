import { getLocale, getTranslations } from 'next-intl/server';

export async function SiteFooter() {
  const t = await getTranslations('common');
  const locale = await getLocale();
  const L = (p: string) => `/${locale}${p}`;
  return (
    <footer className="foot">
      <div className="wrap">
        <p>{t('footer')}</p>
        <nav aria-label={t('footerNav')}>
          <a href={L('/company')}>{t('nav.company')}</a>
          <a href={L('/lab')}>{t('nav.lab')}</a>
          <a href={L('/shop')}>{t('nav.shop')}</a>
          <a href={L('/impact')}>{t('nav.impact')}</a>
        </nav>
      </div>
    </footer>
  );
}
