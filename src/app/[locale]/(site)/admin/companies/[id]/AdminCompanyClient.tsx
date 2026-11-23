'use client';

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Sheet, type SheetHandle } from '@/components/site/Sheet';
import { Field, describedBy } from '@/components/site/ui';
import { useBlurValidation } from '@/components/forms/useBlurValidation';
import { setCompanyStatus, setCalled, setDocumentStatus, documentUrl } from '@/lib/actions/admin';
import { toast } from '@/lib/toast';

export type AdminCompany = { id: string; legal_name: string; role: 'oil_company' | 'lab' | 'builder'; status: string; rc_number: string | null; nif: string | null;
  nis: string | null; algerac_number: string | null; phone: string | null; email_domain: string; called_switchboard: boolean; emails: string[] };
export type AdminDoc = { id: string; kind: string; status: 'pending' | 'approved' | 'rejected'; reviewer_note: string | null; created_at: string };

export function AdminCompanyClient({ locale, c, docs }: { locale: string; c: AdminCompany; docs: AdminDoc[] }) {
  const t = useTranslations('adminP');
  const ta = useTranslations('account');
  const ts = useTranslations('signup');
  const tc = useTranslations('common');
  const tg = useTranslations('gate');
  const tco = useTranslations('company');
  const router = useRouter();
  const sheet = useRef<SheetHandle>(null);
  const [called, setCalledState] = useState(c.called_switchboard);
  const [pending, start] = useTransition();
  const { errors, bind, validate } = useBlurValidation({ reason: (v) => (v ? '' : t('reasonMsg')) });

  const run = (fn: () => Promise<{ ok: boolean }>, done: string) => start(async () => {
    const res = await fn();
    if (!res.ok) { toast(tg('error')); return; }
    toast(done); router.refresh();
  });

  const facts: [string, string | null][] = [
    [t('rc'), c.rc_number], [t('nif'), c.nif], [t('nis'), c.nis], [t('algerac'), c.algerac_number], [t('phone'), c.phone],
    [t('domain'), c.email_domain], [t('users'), c.emails.join(', ')],
  ];

  return (
    <>
      <section className="phead">
        <div>
          <p className="over">{ta(`roles.${c.role}`)}</p>
          <h1 className="h1" style={{ fontSize: 'clamp(40px,5vw,72px)' }}><span className="ln" data-reveal="glitch">{c.legal_name}</span></h1>
        </div>
        <div className="pside">
          <div className="acts"><span className={c.status === 'verified' ? 'vb ok' : 'vb wait'}>{c.status === 'verified' ? tc('verified') : c.status === 'pending' ? t('fPending') : t('fRejected')}</span></div>
          <label className="chk" style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
            <input type="checkbox" checked={called} style={{ width: 20, height: 20, accentColor: 'var(--g)' }}
              onChange={(e) => { const v = e.target.checked; setCalledState(v); run(() => setCalled({ companyId: c.id, called: v }), t('saved')); }} />
            <span>{t('called')}</span>
          </label>
          <div className="acts">
            <button className="pill f" type="button" aria-busy={pending || undefined}
              onClick={() => run(() => setCompanyStatus({ companyId: c.id, status: 'verified', locale }), t('approved', { name: c.legal_name }))}>{t('approve')}</button>
            <button className="pill k" type="button" onClick={(e) => sheet.current?.open(e.currentTarget)}>{t('reject')}</button>
          </div>
        </div>
      </section>

      <div className="split">
        <section className="main" aria-labelledby="dch">
          <div className="sh"><h2 className="h2" id="dch">{t('docs')}</h2></div>
          <div className="frame">
            {docs.length ? (
              <div className="tbl"><table>
                <tbody>
                  {docs.map((d) => (
                    <tr key={d.id}>
                      <td>{(ts.raw(`docs.${d.kind}`) as string[])[0]}</td>
                      <td><span className={d.status === 'approved' ? 'vb ok' : 'vb wait'}>{t(`docStatus.${d.status}`)}</span></td>
                      <td><div className="acts" style={{ justifyContent: 'flex-end' }}>
                        <button className="pill k sm" type="button" onClick={() => start(async () => {
                          const res = await documentUrl({ docId: d.id });
                          if (res.ok) window.open(res.data.url, '_blank', 'noopener,noreferrer'); else toast(tg('error'));
                        })}>{t('openDoc')}</button>
                        <button className="pill o sm" type="button" onClick={() => run(() => setDocumentStatus({ docId: d.id, status: 'approved' }), t('saved'))}>{t('approveDoc')}</button>
                        <button className="pill k sm" type="button" onClick={() => run(() => setDocumentStatus({ docId: d.id, status: 'rejected' }), t('saved'))}>{t('rejectDoc')}</button>
                      </div></td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            ) : <div className="empty"><b>{t('docs')}</b>{t('noDocs')}</div>}
          </div>
        </section>
        <aside className="side" aria-labelledby="cih">
          <div className="sh"><h2 className="h2" id="cih">{t('company')}</h2></div>
          <dl className="facts2" style={{ borderTop: '2px solid var(--ink)' }}>
            {facts.map(([k, v]) => <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: 16, padding: '14px 0', borderBottom: '1px solid var(--hair)' }}><dt className="muted">{k}</dt><dd style={{ fontWeight: 600, textAlign: 'right', overflowWrap: 'anywhere' }}>{v || '—'}</dd></div>)}
          </dl>
        </aside>
      </div>

      <Sheet ref={sheet} id="rejsheet" title={t('reject')} closeLabel={t('reject')}
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          if (!validate(form)) return;
          const reason = String(new FormData(form).get('reason') ?? '');
          sheet.current?.close();
          run(() => setCompanyStatus({ companyId: c.id, status: 'rejected', reason, locale }), t('rejected', { name: c.legal_name }));
        }}
        footer={<><button className="pill k" type="button" onClick={() => sheet.current?.close()}>{tco('cancel')}</button><button className="pill f" type="submit">{t('reject')}</button></>}>
        <Field id="rr" label={t('reason')} req error={errors.reason}>
          <textarea id="rr" required maxLength={500} placeholder={t('reasonPh')} aria-describedby={describedBy('rr', errors.reason)} {...bind('reason')} />
        </Field>
      </Sheet>
    </>
  );
}
