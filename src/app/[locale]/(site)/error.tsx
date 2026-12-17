'use client';

import { useTranslations } from 'next-intl';

// Shown when a page's database read fails (see src/lib/must.ts), so a failure never looks like "no data".
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations('common');
  return (
    <main className="wrap">
      <section className="gatep" aria-labelledby="er" role="alert">
        <p className="over">{t('errorOver')}</p>
        <h1 className="h1" id="er" style={{ fontSize: 'clamp(40px,5vw,64px)' }}>{t('errorTitle')}</h1>
        <p className="lede">{t('errorText')}</p>
        <div className="acts"><button className="pill f" type="button" onClick={() => retry()}>{t('errorRetry')}</button></div>
      </section>
    </main>
  );
}
