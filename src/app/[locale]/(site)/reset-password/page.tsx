import { redirect } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { createClient } from '@/lib/supabase/server';
import { PasswordForm } from '@/components/forms/PasswordForm';
import '@/styles/login.css';

/** Reached from the reset email (via /api/auth/callback, which set a short-lived session). */
export default async function ResetPasswordPage({ params }: PageProps<'/[locale]/reset-password'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect(`/${locale}/forgot-password?expired=1`);
  const t = await getTranslations('forgot');
  return (
    <main className="wrap pg-login">
      <div className="auth">
        <section className="card" aria-labelledby="rt">
          <h1 id="rt">{t('newTitle')}</h1>
          <div style={{ marginTop: 22 }}><PasswordForm submitLabel={t('save')} savedMsg={t('saved')} after={`/${locale}/start`} /></div>
        </section>
      </div>
    </main>
  );
}
