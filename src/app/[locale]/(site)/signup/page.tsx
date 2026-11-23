import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { getAccount } from '@/lib/auth';
import { SignupWizard } from './SignupWizard';
import '@/styles/signup.css';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('signup');
  return { title: t('metaTitle') };
}

export default async function SignupPage({ params }: PageProps<'/[locale]/signup'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  if (await getAccount()) redirect(`/${locale}/account`);
  const t = await getTranslations('signup');
  return (
    <main className="wrap pg-signup">
      <div className="su">
        <section className="card" aria-labelledby="st">
          <h1 id="st">{t('title')}</h1>
          <SignupWizard locale={locale} />
        </section>
        <aside aria-labelledby="whyh">
          <h2 className="h2" id="whyh">{t('whyH')}</h2>
          <p className="hint" style={{ margin: '8px 0 14px' }} id="whyp">{t('whyP')}</p>
          <div className="levels" id="levels">
            {(t.raw('levels') as string[][]).map(([a, b]) => <div key={a}><b>{a}</b><p>{b}</p></div>)}
          </div>
        </aside>
      </div>
    </main>
  );
}
