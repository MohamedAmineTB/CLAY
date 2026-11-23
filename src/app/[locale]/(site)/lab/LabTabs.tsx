import { getTranslations } from 'next-intl/server';

/** Sub-tabs shared by the lab pages (lab.html / marketplace.html). */
export async function LabTabs({ locale, current }: { locale: string; current: 'jobs' | 'find' | 'products' }) {
  const t = await getTranslations('lab');
  const tabs = [
    ['jobs', `/${locale}/lab`, t('tabJobs')],
    ['find', `/${locale}/lab/find-waste`, t('tabFind')],
    ['products', `/${locale}/lab/products`, t('tabProducts')],
  ] as const;
  return (
    <nav className="tabs" aria-label={t('tabsAria')}>
      {tabs.map(([k, href, label]) => <a key={k} href={href} aria-current={k === current ? 'page' : undefined}>{label}</a>)}
    </nav>
  );
}
