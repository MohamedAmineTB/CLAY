'use client';

import { useActionState } from 'react';
import { useTranslations } from 'next-intl';
import { signIn, type SignInState } from '@/lib/actions/auth';
import { useBlurValidation } from '@/components/forms/useBlurValidation';
import { Field, describedBy } from '@/components/site/ui';

const initial: SignInState = { error: null };

export function LoginForm({ locale, next }: { locale: string; next: string }) {
  const t = useTranslations('auth');
  const [state, action, pending] = useActionState(signIn, initial);
  const { errors, bind, onSubmit } = useBlurValidation({
    email: (v) => (v ? '' : t('emailMsg')),
    password: (v) => (v ? '' : t('pwMsg')),
  });

  const alert =
    state.error === 'invalid' ? t.rich('errInvalid', { link: (chunks) => <a href={`/${locale}/signup`}>{chunks}</a> })
      : state.error === 'rate' ? t('errRate')
      : state.error === 'missing' ? t('errMissing')
      : null;

  return (
    <div className="auth">
      <section className="card" aria-labelledby="lt">
        <h1 id="lt">{t('title')}</h1>
        <p className="lede" style={{ margin: '10px 0 22px' }}>{t('lede')}</p>
        <form className="form" id="lf" noValidate action={action} onSubmit={onSubmit}>
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="next" value={next} />
          <p className={alert ? 'alert show' : 'alert'} id="al" role="alert">{alert}</p>
          <Field id="em" label={t('email')} error={errors.email}>
            <input id="em" type="email" autoComplete="username" required maxLength={254} aria-describedby={describedBy('em', errors.email)} {...bind('email')} />
          </Field>
          <Field id="pw" label={t('pw')} error={errors.password}>
            <input id="pw" type="password" autoComplete="current-password" required maxLength={128} aria-describedby={describedBy('pw', errors.password)} {...bind('password')} />
          </Field>
          <button className="pill f" type="submit" style={{ width: '100%' }} aria-busy={pending || undefined}>{t('submit')}</button>
          <div className="row">
            <a className="lnk2" href={`/${locale}/signup`}>{t('create')}</a>
            <a className="lnk2" href={`/${locale}/forgot-password`}>{t('forgot')}</a>
          </div>
        </form>
      </section>
    </div>
  );
}
