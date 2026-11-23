'use client';

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { saveDetails, saveSite, uploadDocument } from '@/lib/actions/account';
import { useBlurValidation } from '@/components/forms/useBlurValidation';
import { Field, describedBy } from '@/components/site/ui';
import { MAX_UPLOAD_BYTES, UPLOAD_TYPES, type DocKind } from '@/lib/domain';
import { toast } from '@/lib/toast';

export type Details = { rc_number: string | null; nif: string | null; nis: string | null; algerac_number: string | null; phone: string | null };
export type DocRow = { id: string; kind: DocKind; status: 'pending' | 'approved' | 'rejected'; reviewer_note: string | null };
export type SiteRow = { id: string; name: string; lat: number | null; lng: number | null };
const digits = (v: string) => v.replace(/[\s.\-]/g, '');

export function DetailsForm({ role, locked, initial }: { role: string; locked: boolean; initial: Record<string, string> }) {
  const t = useTranslations('signup');
  const t2 = useTranslations('account2');
  const tg = useTranslations('gate');
  const router = useRouter();
  const [pending, start] = useTransition();
  const { errors, bind, validate } = useBlurValidation({
    rc_number: (v) => (!v || v.replace(/\s/g, '').length >= 6 ? '' : t('rcErr')),
    nif: (v) => (!v || /^\d{15}(\d{5})?$/.test(digits(v)) ? '' : t('nifErr')),
    nis: (v) => (!v || /^\d{15}$/.test(digits(v)) ? '' : t('nisErr')),
    algerac_number: () => '', phone: () => '',
  });
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!validate(e.currentTarget)) return;
    const fd = Object.fromEntries(new FormData(e.currentTarget));
    start(async () => {
      const res = await saveDetails(fd);
      if (!res.ok) { toast(res.error === 'conflict' ? t('errNif') : tg('error')); return; }
      toast(t2('detailsSaved')); router.refresh();
    });
  };
  const f = (name: string, id: string, label: string, ph: string, help?: string, mode?: 'numeric' | 'tel') => (
    <Field id={id} label={label} help={help ?? t('later')} error={errors[name]}>
      <input id={id} defaultValue={initial[name]} disabled={locked} inputMode={mode === 'numeric' ? 'numeric' : undefined} type={mode === 'tel' ? 'tel' : 'text'} maxLength={40} placeholder={ph} aria-describedby={describedBy(id, errors[name], true)} {...bind(name)} />
    </Field>
  );
  return (
    <form className="form" noValidate onSubmit={submit}>
      <div className="row2">{f('rc_number', 'arc', t('rc'), t('rcPh'))}{f('nif', 'anif', t('nif'), t('nifPh'), t('nifHelp'), 'numeric')}</div>
      <div className="row2">{f('nis', 'anis', t('nis'), t('nisPh'), undefined, 'numeric')}{f('phone', 'aph', t('ph'), t('phPh'), undefined, 'tel')}</div>
      {role === 'lab' ? f('algerac_number', 'aalg', t('algerac'), t('algeracPh'), t('algeracHelp')) : <input type="hidden" name="algerac_number" defaultValue={initial.algerac_number} />}
      {!locked ? <div><button className="pill f" type="submit" aria-busy={pending || undefined}>{t2('saveDetails')}</button></div> : null}
    </form>
  );
}

export function DocsUpload({ kinds, docs }: { kinds: DocKind[]; docs: DocRow[] }) {
  const t = useTranslations('signup');
  const t2 = useTranslations('account2');
  const ta = useTranslations('adminP');
  const tg = useTranslations('gate');
  const router = useRouter();
  const [busy, setBusy] = useState<DocKind | null>(null);
  const inputs = useRef<Partial<Record<DocKind, HTMLInputElement | null>>>({});
  const upload = async (kind: DocKind) => {
    const file = inputs.current[kind]?.files?.[0];
    if (!file || !UPLOAD_TYPES[file.type] || file.size > MAX_UPLOAD_BYTES) { toast(t('fileBad')); return; }
    setBusy(kind);
    const fd = new FormData(); fd.set('kind', kind); fd.set('file', file);
    const res = await uploadDocument(fd);
    setBusy(null);
    if (!res.ok) { toast(res.error === 'invalid' ? t('fileBad') : tg('error')); return; }
    toast(t2('uploaded')); if (inputs.current[kind]) inputs.current[kind]!.value = ''; router.refresh();
  };
  return (
    <div className="docs" style={{ display: 'grid', gap: 12 }}>
      {kinds.map((k) => {
        const [label, desc] = t.raw(`docs.${k}`) as string[];
        const latest = docs.find((d) => d.kind === k);
        return (
          <div key={k} className="field" style={{ border: '1.5px dashed #c9ccd2', borderRadius: 12, padding: '14px 16px' }}>
            <label htmlFor={`up_${k}`} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <span>{label}</span>
              <span className={latest?.status === 'approved' ? 'vb ok' : 'vb wait'}>{latest ? ta(`docStatus.${latest.status}`) : t2('none')}</span>
            </label>
            <p className="help" style={{ marginTop: 0, marginBottom: 8 }}>{desc} {t('fileHelp')}</p>
            {latest?.reviewer_note ? <p className="err">{latest.reviewer_note}</p> : null}
            <div className="acts">
              <input type="file" id={`up_${k}`} accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" ref={(el) => { inputs.current[k] = el; }} style={{ font: 'inherit', fontSize: 14, maxWidth: '100%' }} />
              <button className="pill k sm" type="button" aria-busy={busy === k || undefined} onClick={() => upload(k)}>{t2('upload')}</button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function SitesForm({ sites }: { sites: SiteRow[] }) {
  const t2 = useTranslations('account2');
  const tg = useTranslations('gate');
  const router = useRouter();
  const [pending, start] = useTransition();
  const num = (v: string, lo: number, hi: number) => !v || (/^-?\d+([.,]\d+)?$/.test(v) && +v.replace(',', '.') >= lo && +v.replace(',', '.') <= hi);
  const { errors, bind, validate, reset } = useBlurValidation({
    name: (v) => (v ? '' : t2('siteErr')),
    lat: (v) => (num(v, -90, 90) ? '' : t2('siteErr')),
    lng: (v) => (num(v, -180, 180) ? '' : t2('siteErr')),
  });
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (!validate(form)) return;
    const fd = Object.fromEntries(new FormData(form));
    start(async () => {
      const res = await saveSite(fd);
      if (!res.ok) { toast(res.error === 'invalid' ? t2('siteErr') : tg('error')); return; }
      toast(t2('siteSaved')); form.reset(); reset(); router.refresh();
    });
  };
  return (
    <>
      {sites.length ? (
        <div className="tbl" style={{ marginBottom: 18 }}>
          <table>
            <thead><tr><th scope="col">{t2('siteName')}</th><th scope="col">{t2('lat')}</th><th scope="col">{t2('lng')}</th></tr></thead>
            <tbody>{sites.map((s) => <tr key={s.id}><td>{s.name}</td><td>{s.lat ?? '—'}</td><td>{s.lng ?? '—'}</td></tr>)}</tbody>
          </table>
        </div>
      ) : null}
      <form className="form" noValidate onSubmit={submit}>
        <Field id="sn" label={t2('siteName')} error={errors.name}><input id="sn" maxLength={200} aria-describedby={describedBy('sn', errors.name)} {...bind('name')} /></Field>
        <div className="row2">
          <Field id="sla" label={t2('lat')} error={errors.lat}><input id="sla" inputMode="decimal" placeholder={t2('latPh')} aria-describedby={describedBy('sla', errors.lat)} {...bind('lat')} /></Field>
          <Field id="sln" label={t2('lng')} error={errors.lng}><input id="sln" inputMode="decimal" placeholder={t2('lngPh')} aria-describedby={describedBy('sln', errors.lng)} {...bind('lng')} /></Field>
        </div>
        <div><button className="pill k" type="submit" aria-busy={pending || undefined}>{t2('addSite')}</button></div>
      </form>
    </>
  );
}
