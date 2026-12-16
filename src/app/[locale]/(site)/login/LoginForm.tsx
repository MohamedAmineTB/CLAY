'use client';

import { useActionState, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { signIn, type SignInState } from '@/lib/actions/auth';
import { useBlurValidation } from '@/components/forms/useBlurValidation';
import { Field, describedBy } from '@/components/site/ui';
import type { DemoAccount } from '@/lib/demo';

const initial: SignInState = { error: null };

export function LoginForm({ locale, next, demo }: { locale: string; next: string; demo: DemoAccount[] }) {
  const t = useTranslations('auth');
  const ts = useTranslations('signup');
  const form = useRef<HTMLFormElement>(null);
  const tryDemo = (a: DemoAccount) => {
    const f = form.current;
    if (!f) return;
    (f.elements.namedItem('email') as HTMLInputElement).value = a.email;
    (f.elements.namedItem('password') as HTMLInputElement).value = a.password;
    f.requestSubmit();
  };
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
        <form className="form" id="lf" ref={form} noValidate action={action} onSubmit={onSubmit}>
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
      {demo.length ? (
        <section className="demo" aria-labelledby="dh">
          <h2 id="dh">{t('demoH')}</h2>
          <p className="muted" style={{ marginTop: 6 }}>{t('demoP')}</p>
          <div className="dacc">
            {demo.map((a) => {
              const [role, what] = ts.raw(`roles.${a.role}`) as [string, string];
              return (
                <button key={a.email} type="button" disabled={pending} aria-label={t('demoGo', { role })} onClick={() => tryDemo(a)}>
                  <span><b>{role}</b><small>{what}</small></span>
                  <small>{a.email}</small>
                </button>
              );
            })}
          </div>
          <p className="muted" style={{ marginTop: 12, fontSize: 13 }}>{t('demoNote')}</p>
        </section>
      ) : null}
    </div>
  );
}
