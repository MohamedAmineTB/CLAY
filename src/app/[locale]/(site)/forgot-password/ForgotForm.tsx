'use client';

import { useActionState } from 'react';
import { useTranslations } from 'next-intl';
import { requestPasswordReset, type SimpleState } from '@/lib/actions/auth';
import { useBlurValidation } from '@/components/forms/useBlurValidation';
import { Field, describedBy } from '@/components/site/ui';

const initial: SimpleState = { ok: false, error: null };

export function ForgotForm({ locale, expired }: { locale: string; expired: boolean }) {
  const t = useTranslations('forgot');
  const ta = useTranslations('auth');
  const [state, action, pending] = useActionState(requestPasswordReset, initial);
  const { errors, bind, onSubmit } = useBlurValidation({ email: (v) => (v ? '' : ta('emailMsg')) });
  const alert = state.error === 'rate' ? ta('errRate') : state.error === 'invalid' ? ta('emailMsg') : expired && !state.ok ? t('expired') : null;
  return (
    <div className="auth">
      <section className="card" aria-labelledby="ft">
        <h1 id="ft">{t('title')}</h1>
        <p className="lede" style={{ margin: '10px 0 22px' }}>{t('lede')}</p>
        {state.ok ? (
          <p className="pend" role="status" style={{ background: '#e3f1ec', color: '#0b5a49', borderColor: '#bfe0d3' }}>{t('sent')}</p>
        ) : (
          <form className="form" noValidate action={action} onSubmit={onSubmit}>
            <input type="hidden" name="locale" value={locale} />
            <p className={alert ? 'alert show' : 'alert'} role="alert">{alert}</p>
            <Field id="fem" label={ta('email')} error={errors.email}>
              <input id="fem" type="email" autoComplete="username" required maxLength={254} aria-describedby={describedBy('fem', errors.email)} {...bind('email')} />
            </Field>
            <button className="pill f" type="submit" style={{ width: '100%' }} aria-busy={pending || undefined}>{t('submit')}</button>
          </form>
        )}
        <div className="row" style={{ marginTop: 12 }}><a className="lnk2" href={`/${locale}/login`}>{ta('submit')}</a></div>
      </section>
    </div>
  );
}
