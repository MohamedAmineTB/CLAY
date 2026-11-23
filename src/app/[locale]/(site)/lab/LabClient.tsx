'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Sheet, type SheetHandle } from '@/components/site/Sheet';
import { Tag, Chev, Field, describedBy, type BatchStatus } from '@/components/site/ui';
import { useBlurValidation, numberRule } from '@/components/forms/useBlurValidation';
import { decideRequest, issueCertificate } from '@/lib/actions/lab';
import { METALS, SAFE_USES, TREATMENTS } from '@/lib/domain';
import { toast } from '@/lib/toast';

export type Job = { requestId: string | null; batchId: string; code: string; waste: string; qty: number; from: string; askedDays: number; kind: 'request' | 'plant'; status: BatchStatus; hasCert: boolean };

export function LabClient({ locale, org, verified, accredited, jobs }: { locale: string; org: string; verified: boolean; accredited: boolean; jobs: Job[] }) {
  const t = useTranslations('lab');
  const tl = useTranslations('labels');
  const tg = useTranslations('gate');
  const tc = useTranslations('company');
  const router = useRouter();
  const sheet = useRef<SheetHandle>(null);
  const [tab, setTab] = useState<'req' | 'plant'>('req');
  const [cur, setCur] = useState<Job | null>(null);
  const flash = useRef<string | null>(null);
  const [pv, setPv] = useState({ ob: '', oa: '', hm: 'within', tm: 'thermal_desorption', us: 'bricks' });
  const [pending, start] = useTransition();

  const req = jobs.filter((j) => j.kind === 'request');
  const plant = jobs.filter((j) => j.kind === 'plant');
  const { errors, bind, validate, reset } = useBlurValidation({
    oil_before: numberRule(t('obMsg'), tc('numMsg'), (max) => tc('maxMsg', { max }), 100),
    oil_after: numberRule(t('oaMsg'), tc('numMsg'), (max) => tc('maxMsg', { max }), 100),
  });

  useEffect(() => {
    const code = flash.current;
    if (!code) return;
    flash.current = null;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    document.querySelector(`[data-id="${code}"]`)?.animate([{ background: '#e3f1ec' }, { background: 'transparent' }], { duration: 1800 });
  }, [jobs, tab]);

  const when = (days: number) => (days <= 0 ? t('today') : days === 1 ? t('yesterday') : t('daysAgo', { n: days }));
  const blocked = () => { toast(tg('needVerified')); };

  const decide = (j: Job, accept: boolean) => {
    if (!verified) return blocked();
    start(async () => {
      const res = await decideRequest({ requestId: j.requestId, accept });
      if (!res.ok) { toast(res.error === 'not_verified' ? tg('needVerified') : tg('error')); return; }
      toast(accept ? t('accepted', { id: j.code }) : t('declined', { id: j.code }));
      if (accept) flash.current = j.code;
      router.refresh();
    });
  };

  const openCert = (j: Job, el: HTMLElement) => {
    if (!verified) return blocked();
    if (!accredited) { toast(t('notAccredited')); return; }
    setCur(j);
    sheet.current?.open(el);
  };

  const bad = pv.hm === 'above' || pv.us === 'none';
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (!validate(form) || !cur) return;
    const j = cur;
    start(async () => {
      const res = await issueCertificate({ batchId: j.batchId, oil_before: pv.ob, oil_after: pv.oa, metals: pv.hm, treatment: pv.tm, use: pv.us });
      if (!res.ok) { toast(res.error === 'not_accredited' ? t('notAccredited') : res.error === 'not_verified' ? tg('needVerified') : tg('error')); return; }
      sheet.current?.close(); form.reset(); reset(); setPv({ ob: '', oa: '', hm: 'within', tm: 'thermal_desorption', us: 'bricks' });
      flash.current = j.code;
      toast(res.data.disposal ? t('disposal', { id: j.code }) : t('issued', { id: j.code }));
      router.refresh();
    });
  };

  const list = tab === 'req' ? req : plant;
  const th = (tab === 'req' ? t.raw('thReq') : t.raw('thPlant')) as string[];

  return (
    <>
      <section className="phead">
        <div>
          <p className="over">{t('over', { name: org })}</p>
          <h1 className="h1"><span className="ln" data-reveal="glitch">{t('h1')}</span></h1>
        </div>
        <div className="pside">
          <p className="lede">{t('lede')}</p>
          <div className="acts"><a className="pill f" href={`/${locale}/lab/find-waste`}>{t('findMore')}</a></div>
        </div>
      </section>

      <ol className="guide" aria-label={t('guideAria')}>
        {(t.raw('guide') as string[][]).map(([b, s]) => <li key={b}><div><b>{b}</b><span>{s}</span></div></li>)}
      </ol>

      <section aria-label={t('queueAria')}>
        <div className="frame">
          <div className="qtabs" role="tablist" aria-label={t('jobsAria')}>
            <button role="tab" type="button" aria-selected={tab === 'req'} aria-controls="pane" id="t-req" onClick={() => setTab('req')}>{t('tReq')} <span className="count" id="c-req">{req.length}</span></button>
            <button role="tab" type="button" aria-selected={tab === 'plant'} aria-controls="pane" id="t-plant" onClick={() => setTab('plant')}>{t('tPlant')} <span className="count" id="c-plant">{plant.length}</span></button>
          </div>
          <div id="pane" role="tabpanel" aria-labelledby={`t-${tab}`}>
            <div className="tbl">
              <table>
                <thead><tr>{th.map((h, i) => <th key={h} scope="col">{i === th.length - 1 ? <span className="sr">{h}</span> : h}</th>)}</tr></thead>
                <tbody id="rows">
                  {list.map((j) => (
                    <tr key={`${j.kind}-${j.batchId}`} data-id={j.code}>
                      <td className="id">{j.code}</td>
                      <td>{tl(`waste.${j.waste}`)}</td>
                      <td>{j.qty} t</td>
                      {tab === 'req' ? (
                        <>
                          <td>{j.from}</td>
                          <td>{when(j.askedDays)}</td>
                          <td><div className="acts2">
                            <button className="pill k sm" type="button" aria-busy={pending || undefined} onClick={() => decide(j, false)}>{t('decline')}</button>
                            <button className="pill f sm" type="button" aria-busy={pending || undefined} onClick={() => decide(j, true)}>{t('accept')}</button>
                          </div></td>
                        </>
                      ) : (
                        <>
                          <td><Tag status={j.status} label={tl(`status.${j.status}`)} /></td>
                          <td><div className="acts2">
                            {!j.hasCert ? (
                              <button className="pill f sm" type="button" onClick={(e) => openCert(j, e.currentTarget)}>{t('issue')}</button>
                            ) : (
                              <a className="lnk" href={`/${locale}/company/batches/${j.batchId}`}>{t('track')} <Chev /></a>
                            )}
                          </div></td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {list.length === 0 ? (
              tab === 'req' ? (
                <div className="empty" id="empty"><b>{t('emptyReqB')}</b>{t('emptyReqT')}<br /><a className="pill f sm" href={`/${locale}/lab/find-waste`} style={{ marginTop: 14 }}>{t('findNear')}</a></div>
              ) : (
                <div className="empty" id="empty"><b>{t('emptyPlantB')}</b>{t('emptyPlantT')}</div>
              )
            ) : null}
          </div>
        </div>
      </section>

      <Sheet ref={sheet} id="certsheet" title={t('sheetH')} sub={cur ? t('batchSub', { id: cur.code, w: tl(`waste.${cur.waste}`) }) : ''} closeLabel={t('closeX')} onSubmit={submit}
        footer={<><button className="pill k" type="button" onClick={() => sheet.current?.close()}>{t('cancel')}</button><button className="pill f" type="submit" aria-busy={pending || undefined}>{t('sign')}</button></>}>
        <div className="row2">
          <Field id="ob" label={t('ob')} req error={errors.oil_before}>
            <input id="ob" inputMode="decimal" required placeholder={t('obPh')} aria-describedby={describedBy('ob', errors.oil_before)} {...bind('oil_before')}
              onChange={(e) => { bind('oil_before').onChange(e); setPv((p) => ({ ...p, ob: e.target.value })); }} />
          </Field>
          <Field id="oa" label={t('oa')} req error={errors.oil_after}>
            <input id="oa" inputMode="decimal" required placeholder={t('oaPh')} aria-describedby={describedBy('oa', errors.oil_after)} {...bind('oil_after')}
              onChange={(e) => { bind('oil_after').onChange(e); setPv((p) => ({ ...p, oa: e.target.value })); }} />
          </Field>
        </div>
        <Field id="hm" label={t('hm')}>
          <select id="hm" value={pv.hm} onChange={(e) => setPv((p) => ({ ...p, hm: e.target.value }))}>{METALS.map((m) => <option key={m} value={m}>{tl(`metals.${m}`)}</option>)}</select>
        </Field>
        <Field id="tm" label={t('tm')}>
          <select id="tm" value={pv.tm} onChange={(e) => setPv((p) => ({ ...p, tm: e.target.value }))}>{TREATMENTS.map((m) => <option key={m} value={m}>{tl(`treatment.${m}`)}</option>)}</select>
        </Field>
        <Field id="us" label={t('us')}>
          <select id="us" value={pv.us} onChange={(e) => setPv((p) => ({ ...p, us: e.target.value }))}>{SAFE_USES.map((m) => <option key={m} value={m}>{tl(`use.${m}`)}</option>)}</select>
        </Field>
        <div>
          <p style={{ fontSize: 14.5, fontWeight: 600 }}>{t('preview')}</p>
          <div className="prev" aria-live="polite">
            <div className="hd"><span>{t('certificate')} <span className="id">CERT-[0000]</span> · <span id="p-id">{cur?.code}</span></span><span className="muted">{org}</span></div>
            <div className="g">
              <div><p className="k">{t('pOb')}</p><p className="v" id="p-ob">{pv.ob.trim() || '—'} %</p></div>
              <div><p className="k">{t('pOa')}</p><p className="v" id="p-oa" style={{ color: 'var(--g)' }}>{pv.oa.trim() || '—'} %</p></div>
              <div><p className="k">{t('pHm')}</p><p className="v" id="p-hm">{tl(`metals.${pv.hm}`)}</p></div>
              <div><p className="k">{t('pTm')}</p><p className="v" id="p-tm" style={{ fontSize: 19 }}>{tl(`treatment.${pv.tm}`)}</p></div>
            </div>
            <p className="vd" id="p-vd" style={{ color: bad ? 'var(--red)' : 'var(--g)' }}>{bad ? t('vdBad') : t('vdOk', { use: tl(`use.${pv.us}`).toLowerCase() })}</p>
          </div>
        </div>
      </Sheet>
    </>
  );
}
