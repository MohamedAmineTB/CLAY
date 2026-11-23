'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { signUp, uploadDocument, type SignUpError } from '@/lib/actions/account';
import { useBlurValidation } from '@/components/forms/useBlurValidation';
import { Field, describedBy } from '@/components/site/ui';
import { DOCS_FOR, FREE_EMAIL, MAX_UPLOAD_BYTES, UPLOAD_TYPES, type DocKind } from '@/lib/domain';

type Role = 'oil_company' | 'lab' | 'builder';
const ROLES: Role[] = ['oil_company', 'lab', 'builder'];
const digits = (v: string) => v.replace(/[\s.\-]/g, '');

/** Sign-up wizard (signup.html): Role → Company → Documents (optional) → Done. */
export function SignupWizard({ locale }: { locale: string }) {
  const t = useTranslations('signup');
  const [step, setStep] = useState(0);
  const [role, setRole] = useState<Role | null>(null);
  const [roleErr, setRoleErr] = useState(false);
  const [files, setFiles] = useState<Partial<Record<DocKind, File>>>({});
  const [badFile, setBadFile] = useState<DocKind | null>(null);
  const [authOk, setAuthOk] = useState(false);
  const [docErr, setDocErr] = useState('');
  const [alert, setAlert] = useState('');
  const [uploaded, setUploaded] = useState(0);
  const [pending, start] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const values = useRef<Record<string, string>>({});
  const later = t('later');

  const { errors, bind, validate, setError } = useBlurValidation({
    legal_name: (v) => (v.length >= 2 ? '' : t('orgMsg')),
    email: (v) => (!v ? t('emMsg') : !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v) ? t('emBad') : FREE_EMAIL.test(v) ? t('emFree') : ''),
    password: (v) => (!v ? t('pwMsg') : v.length < 8 || !/[A-Za-z]/.test(v) || !/\d/.test(v) ? t('pwWeak') : ''),
    rc_number: (v) => (!v || v.replace(/\s/g, '').length >= 6 ? '' : t('rcErr')),
    nif: (v) => (!v || /^\d{15}(\d{5})?$/.test(digits(v)) ? '' : t('nifErr')),
    nis: (v) => (!v || /^\d{15}$/.test(digits(v)) ? '' : t('nisErr')),
    algerac_number: () => '',
    phone: () => '',
  });

  useEffect(() => {
    if (step === 0) return;
    const h = form.current?.querySelector<HTMLElement>('.step:not([hidden]) input, .step:not([hidden]) select');
    const id = setTimeout(() => h?.focus(), 30);
    return () => clearTimeout(id);
  }, [step]);

  const errText: Record<SignUpError, string> = {
    invalid: t('errGeneric'), free_email: t('emFree'), exists: t('errExists'), nif_taken: t('errNif'), rate: t('errRate'), confirm: t('errConfirm'), server: t('errGeneric'),
  };

  const create = (withDocs: boolean) => {
    const v = values.current;
    start(async () => {
      setAlert('');
      const res = await signUp({ ...v, role, locale });
      if (!res.ok) {
        setAlert(errText[res.error]);
        if (res.error === 'exists' || res.error === 'free_email') { setStep(1); setError('email', errText[res.error]); }
        if (res.error === 'nif_taken') { setStep(1); setError('nif', errText[res.error]); }
        return;
      }
      if (!res.signedIn) { setAlert(t('errConfirm')); setStep(3); return; }
      let n = 0, failed = false;
      if (withDocs) {
        for (const [kind, file] of Object.entries(files) as [DocKind, File][]) {
          const fd = new FormData(); fd.set('kind', kind); fd.set('file', file);
          const up = await uploadDocument(fd);
          if (up.ok) n++; else failed = true;
        }
      }
      setUploaded(n);
      if (failed) setAlert(t('uploadFail'));
      setStep(3);
    });
  };

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (step === 0) {
      if (!role) { setRoleErr(true); form.current?.querySelector<HTMLInputElement>('input[name=role]')?.focus(); return; }
      setStep(1); return;
    }
    if (step === 1) {
      if (!validate(e.currentTarget)) return;
      const fd = new FormData(e.currentTarget);
      values.current = Object.fromEntries(['legal_name', 'email', 'password', 'rc_number', 'nif', 'nis', 'algerac_number', 'phone'].map((k) => [k, String(fd.get(k) ?? '').trim()]));
      setStep(2); return;
    }
    if (step === 2) {
      const any = Object.keys(files).length > 0;
      if (any && !authOk) { setDocErr(t('authErr')); form.current?.querySelector<HTMLInputElement>('#auth')?.focus(); return; }
      setDocErr('');
      create(any);
    }
  };

  const pick = (kind: DocKind, f: File | undefined) => {
    if (!f) { setFiles((x) => { const y = { ...x }; delete y[kind]; return y; }); return; }
    if (!UPLOAD_TYPES[f.type] || f.size > MAX_UPLOAD_BYTES) { setBadFile(kind); return; }
    setBadFile(null);
    setFiles((x) => ({ ...x, [kind]: f }));
  };

  const steps = t.raw('steps') as string[];
  const nextLabels = t.raw('next') as string[];
  const optHelp = (h?: string) => <>{h ? <>{h} </> : null}<span>{later}</span></>;

  return (
    <>
      <p className="lede" style={{ marginTop: 10 }}>{t('intro')}</p>
      <ol className="prog" id="prog" aria-label={t('stepsAria')}>
        {steps.map((s, i) => <li key={s} className={i < step ? 'done' : i === step ? 'on' : ''} aria-current={i === step ? 'step' : undefined}>{i + 1}. {s}</li>)}
      </ol>
      <p className={alert ? 'alert show' : 'alert'} role="alert" style={alert ? { display: 'block', padding: '12px 14px', borderRadius: 10, background: '#fdecea', color: '#7a1712', border: '1px solid #f5c2bd', marginBottom: 16 } : { display: 'none' }}>{alert}</p>
      <form id="sf" noValidate ref={form} onSubmit={submit}>
        <div className="step" data-s="0" hidden={step !== 0}>
          <fieldset style={{ border: 0 }}>
            <legend className="lbl" id="l0" style={{ fontWeight: 600, marginBottom: 12 }}>{t('roleQ')}</legend>
            <div className="roles2" id="roles">
              {ROLES.map((r) => {
                const [b, s] = t.raw(`roles.${r}`) as string[];
                return <label key={r} className="rc"><input type="radio" name="role" value={r} checked={role === r} onChange={() => { setRole(r); setRoleErr(false); }} /><span><b>{b}</b><small>{s}</small></span></label>;
              })}
            </div>
            {roleErr ? <p className="err" id="roleErr" style={{ color: 'var(--red)', fontSize: 13.5, marginTop: 8 }}>{t('roleErr')}</p> : null}
          </fieldset>
        </div>

        <div className="step form" data-s="1" hidden={step !== 1}>
          <Field id="org" label={t('org')} req help={t('orgHelp')} error={errors.legal_name}>
            <input id="org" required autoComplete="organization" maxLength={200} placeholder={t('orgPh')} aria-describedby={describedBy('org', errors.legal_name, true)} {...bind('legal_name')} />
          </Field>
          <Field id="em" label={t('em')} req error={errors.email}>
            <input id="em" type="email" required autoComplete="email" maxLength={254} placeholder={t('emPh')} aria-describedby={describedBy('em', errors.email)} {...bind('email')} />
          </Field>
          <Field id="pw" label={t('pw')} req help={t('pwHelp')} error={errors.password}>
            <input id="pw" type="password" required autoComplete="new-password" maxLength={128} aria-describedby={describedBy('pw', errors.password, true)} {...bind('password')} />
          </Field>
          <div className="row2">
            <Field id="rc" label={t('rc')} help={optHelp()} error={errors.rc_number}>
              <input id="rc" autoComplete="off" maxLength={40} placeholder={t('rcPh')} aria-describedby={describedBy('rc', errors.rc_number, true)} {...bind('rc_number')} />
            </Field>
            <Field id="nif" label={t('nif')} help={optHelp(t('nifHelp'))} error={errors.nif}>
              <input id="nif" inputMode="numeric" autoComplete="off" maxLength={30} placeholder={t('nifPh')} aria-describedby={describedBy('nif', errors.nif, true)} {...bind('nif')} />
            </Field>
          </div>
          <div className="row2">
            <Field id="nis" label={t('nis')} help={optHelp()} error={errors.nis}>
              <input id="nis" inputMode="numeric" autoComplete="off" maxLength={25} placeholder={t('nisPh')} aria-describedby={describedBy('nis', errors.nis, true)} {...bind('nis')} />
            </Field>
            <Field id="ph" label={t('ph')} help={optHelp()}>
              <input id="ph" type="tel" autoComplete="tel" maxLength={40} placeholder={t('phPh')} aria-describedby="ph-help" {...bind('phone')} />
            </Field>
          </div>
          {role === 'lab' ? (
            <Field id="alg" label={t('algerac')} help={optHelp(t('algeracHelp'))}>
              <input id="alg" autoComplete="off" maxLength={40} placeholder={t('algeracPh')} aria-describedby="alg-help" {...bind('algerac_number')} />
            </Field>
          ) : <input type="hidden" name="algerac_number" value="" />}
        </div>

        <div className="step" data-s="2" hidden={step !== 2}>
          <p className="lbl" id="l2" style={{ fontWeight: 600, marginBottom: 6 }}>{t('docsL')}</p>
          <p className="hint" style={{ marginBottom: 12 }}>{later}</p>
          <div className="docs" id="docs">
            {(role ? DOCS_FOR[role] : []).map((k) => {
              const [label, desc] = t.raw(`docs.${k}`) as string[];
              return (
                <div key={k} className={`doc${badFile === k ? ' bad' : ''}`} id={`${k}-box`}>
                  <label htmlFor={`d_${k}`}>{label} <span className="opt">{t('optional')}</span></label>
                  <small>{desc} {t('fileHelp')}</small>
                  <input type="file" id={`d_${k}`} accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={(e) => pick(k, e.target.files?.[0])} />
                  {badFile === k ? <p className="err" style={{ color: 'var(--red)', fontSize: 13.5, marginTop: 6 }}>{t('fileBad')}</p> : null}
                </div>
              );
            })}
          </div>
          <label className="chk" style={{ marginTop: 16 }}>
            <input type="checkbox" id="auth" checked={authOk} onChange={(e) => setAuthOk(e.target.checked)} />
            <span id="authT">{t('authT')}</span>
          </label>
          {docErr ? <p className="err" id="docErr" style={{ color: 'var(--red)', fontSize: 13.5, marginTop: 8 }}>{docErr}</p> : null}
        </div>

        <div className="step done" data-s="3" hidden={step !== 3} aria-live="polite">
          {step === 3 ? (
            <>
              <p className="over">{t('doneOver')}</p>
              <h2 className="h2">{t('doneH')}</h2>
              <ol className="tl">
                <li className="ok"><b>{t('tl.created')}</b></li>
                <li className={uploaded ? 'ok' : 'now'}><b>{uploaded ? t('tl.docs') : t('tl.docsLater')}</b></li>
                <li className={uploaded ? 'now' : ''}><b>{t('tl.check')}</b><small>{t('tl.checkT')}</small></li>
                {role !== 'builder' ? <li><b>{t('tl.call')}</b><small>{t('tl.callT')}</small></li> : null}
                <li><b>{t('tl.verified')}</b><small>{t('tl.verifiedT')}</small></li>
              </ol>
              <a className="pill f" href={`/${locale}/start`}>{t('look')}</a>
            </>
          ) : null}
        </div>

        <div className="foot2" id="nav2" hidden={step === 3}>
          <button className="pill k" type="button" id="back" hidden={step === 0} onClick={() => setStep((s) => s - 1)}>{t('back')}</button>
          <span style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {step === 2 ? <button className="pill k" type="button" aria-busy={pending || undefined} onClick={() => create(false)}>{t('skipDocs')}</button> : null}
            <button className="pill f" type="submit" id="next" aria-busy={pending || undefined}>{nextLabels[Math.min(step, 2)]}</button>
          </span>
        </div>
      </form>
    </>
  );
}
