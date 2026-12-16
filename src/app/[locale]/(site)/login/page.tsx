import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { getAccount } from '@/lib/auth';
import { safeNextPath } from '@/lib/validation';
import { demoAccounts } from '@/lib/demo';
import { LoginForm } from './LoginForm';
import '@/styles/login.css';

export async function generateMetadata({ params }: PageProps<'/[locale]/login'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'meta' });
  return { title: t('loginTitle') };
}

export default async function LoginPage({ params, searchParams }: PageProps<'/[locale]/login'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const next = typeof sp.next === 'string' ? sp.next : '';
  if (await getAccount()) redirect(safeNextPath(next, `/${locale}/start`));

  return (
    <main className="wrap pg-login">
      <LoginForm locale={locale} next={next} demo={demoAccounts()} />
    </main>
  );
}
