import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ForgotForm } from './ForgotForm';
import '@/styles/login.css';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('forgot');
  return { title: `${t('title')} — C.L.A.Y.` };
}

export default async function ForgotPage({ params, searchParams }: PageProps<'/[locale]/forgot-password'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  return (
    <main className="wrap pg-login">
      <ForgotForm locale={locale} expired={sp.expired === '1'} />
    </main>
  );
}
