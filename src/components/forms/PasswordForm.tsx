'use client';

import { useActionState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { updatePassword, type SimpleState } from '@/lib/actions/auth';
import { useBlurValidation } from './useBlurValidation';
import { Field, describedBy } from '@/components/site/ui';
import { toast } from '@/lib/toast';

const initial: SimpleState = { ok: false, error: null };

/** New-password form (reset link and account page). Same strength rule as sign-up. */
export function PasswordForm({ submitLabel, savedMsg, after }: { submitLabel: string; savedMsg: string; after?: string }) {
  const t = useTranslations('signup');
  const tf = useTranslations('forgot');
  const [state, action, pending] = useActionState(updatePassword, initial);
  const { errors, bind, onSubmit } = useBlurValidation({
    password: (v) => (!v ? t('pwMsg') : v.length < 8 || !/[A-Za-z]/.test(v) || !/\d/.test(v) ? t('pwWeak') : ''),
  });
  useEffect(() => {
    if (!state.ok) return;
    toast(savedMsg);
    if (after) window.location.assign(after);
  }, [state, savedMsg, after]);
  const alert = state.error === 'weak' ? t('pwWeak') : state.error === 'expired' ? tf('expired') : state.error ? t('errGeneric') : null;
  return (
    <form className="form" noValidate action={action} onSubmit={onSubmit}>
      <p className={alert ? 'alert show' : 'alert'} role="alert">{alert}</p>
      <Field id="npw" label={tf('newPw')} help={t('pwHelp')} error={errors.password}>
        <input id="npw" type="password" autoComplete="new-password" required maxLength={128} aria-describedby={describedBy('npw', errors.password, true)} {...bind('password')} />
      </Field>
      <button className="pill f" type="submit" aria-busy={pending || undefined}>{submitLabel}</button>
    </form>
  );
}
