'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Sheet, type SheetHandle } from '@/components/site/Sheet';
import { Tag, Chev, SearchIcon, Field, describedBy, type BatchStatus } from '@/components/site/ui';
import { useBlurValidation, numberRule } from '@/components/forms/useBlurValidation';
import { listWaste } from '@/lib/actions/company';
import { WASTE_TYPES } from '@/lib/domain';
import { toast } from '@/lib/toast';

export type CompanyRow = { id: string; code: string; waste: string; qty: number; site: string; status: BatchStatus; use: string | null };

const GROUP: Record<string, BatchStatus[]> = {
  wait: ['waiting_lab'],
  moving: ['certified', 'recycler_found', 'on_the_road', 'at_plant'],
  done: ['recycled'],
};

export function CompanyClient({ locale, org, verified, rows }: { locale: string; org: string; verified: boolean; rows: CompanyRow[] }) {
  const t = useTranslations('company');
  const tl = useTranslations('labels');
  const tg = useTranslations('gate');
  const router = useRouter();
  const sheet = useRef<SheetHandle>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [f, setF] = useState<'all' | 'wait' | 'moving' | 'done'>('all');
  const [q, setQ] = useState('');
  const flash = useRef<string | null>(null);
  const [pending, start] = useTransition();
  const RM = typeof window !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  const { errors, bind, validate, reset } = useBlurValidation({
    waste_type: (v) => (v ? '' : t('wtMsg')),
    quantity: numberRule(t('qtMsg'), t('numMsg'), (max) => t('maxMsg', { max }), 5000),
    site: (v) => (v ? '' : t('stMsg')),
    ready_from: () => '',
    notes: () => '',
  });

  const href = (id: string) => `/${locale}/company/batches/${id}`;
  const label = (r: CompanyRow) => tl(`waste.${r.waste}`);
  const ql = q.trim().toLowerCase();
  const list = rows.filter((r) => (f === 'all' || GROUP[f].includes(r.status)) && (!ql || `${r.code} ${label(r)} ${r.site}`.toLowerCase().includes(ql)));
  const moving = rows.filter((r) => GROUP.moving.includes(r.status)).length;
  const rec = rows.filter((r) => r.status === 'recycled').reduce((a, r) => a + r.qty, 0);

  useEffect(() => {
    const code = flash.current;
    if (!code) return;
    flash.current = null;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    document.querySelector(`[data-id="${code}"]`)?.animate([{ background: '#e3f1ec' }, { background: 'transparent' }], { duration: 1800 });
  }, [rows, RM]);

  const openSheet = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!verified) { toast(tg('needVerified')); return; }
    sheet.current?.open(e.currentTarget);
  };

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (!validate(form)) return;
    const fd = new FormData(form);
    start(async () => {
      const res = await listWaste(Object.fromEntries(fd));
      if (!res.ok) { toast(res.error === 'not_verified' ? tg('needVerified') : tg('error')); return; }
      setF('all'); setQ(''); flash.current = res.data.code;
      sheet.current?.close(); form.reset(); reset();
      toast(t('toast', { id: res.data.code }));
      router.refresh();
    });
  };

  return (
    <>
      <section className="phead">
        <div>
          <p className="over">{t('over', { name: org })}</p>
          <h1 className="h1"><span className="ln" data-reveal="glitch">{t('h1')}</span></h1>
        </div>
        <div className="pside">
          <p className="lede">{t('lede')}</p>
          <div className="acts"><button className="pill f" type="button" onClick={openSheet} aria-disabled={!verified || undefined}>{t('listNew')}</button></div>
        </div>
      </section>

      <ol className="guide" aria-label={t('guideAria')}>
        {(t.raw('guide') as string[][]).map(([b, s]) => <li key={b}><div><b>{b}</b><span>{s}</span></div></li>)}
      </ol>

      <section aria-labelledby="lh">
        <div className="sh">
          <h2 className="h2" id="lh">{t('batches')}</h2>
          <p className="summary" id="sum">{t.rich('summary', { n: rows.length, m: moving, t: rec, b: (c) => <b>{c}</b> })}</p>
        </div>
        <div className="frame">
          <div className="fbar">
            <label className="search"><span className="sr">{t('searchLabel')}</span><SearchIcon /><input id="q" type="search" placeholder={t('searchPh')} value={q} onChange={(e) => setQ(e.target.value)} /></label>
            <div className="chips" role="group" aria-label={t('filterAria')} id="filt">
              {(['all', 'wait', 'moving', 'done'] as const).map((k) => (
                <button key={k} className="chip" type="button" aria-pressed={f === k} onClick={() => setF(k)}>
                  {t({ all: 'fAll', wait: 'fWait', moving: 'fMoving', done: 'fDone' }[k])}
                </button>
              ))}
            </div>
          </div>
          <div className="tbl">
            <table>
              <thead><tr>{(t.raw('th') as string[]).map((h, i) => <th key={h} scope="col">{i === 5 ? <span className="sr">{h}</span> : h}</th>)}</tr></thead>
              <tbody id="rows">
                {list.map((r) => (
                  <tr key={r.id} className="click" data-id={r.code} onClick={(e) => { if (!(e.target as HTMLElement).closest('a')) router.push(href(r.id)); }}>
                    <td className="id">{r.code}</td>
                    <td>{label(r)}</td>
                    <td>{r.qty} t</td>
                    <td>{r.site}</td>
                    <td><Tag status={r.status} label={tl(`status.${r.status}`)} extra={r.status === 'recycled' && r.use ? tl(`useShort.${r.use}`).toLowerCase() : undefined} /></td>
                    <td className="go"><a href={href(r.id)}>{t('view')} <Chev /></a></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {rows.length === 0 ? (
            <div className="empty"><b>{t('noneB')}</b>{t('noneT')}<br /><button className="pill f sm" type="button" style={{ marginTop: 14 }} onClick={openSheet}>{t('listNew')}</button></div>
          ) : list.length === 0 ? (
            <div className="empty" id="empty"><b>{t('emptyB')}</b>{t('emptyT')} <br /><button className="pill k sm" type="button" id="clear" style={{ marginTop: 14 }} onClick={() => { setF('all'); setQ(''); }}>{t('showAll')}</button></div>
          ) : null}
        </div>
      </section>

      <Sheet ref={sheet} id="newsheet" title={t('sheetH')} sub={t('sheetP')} closeLabel={t('closeX')} onSubmit={submit} formRef={formRef}
        footer={<><button className="pill k" type="button" onClick={() => sheet.current?.close()}>{t('cancel')}</button><button className="pill f" type="submit" aria-busy={pending || undefined}>{t('submit')}</button></>}>
        <Field id="wt" label={t('wt')} req error={errors.waste_type}>
          <select id="wt" required aria-describedby={describedBy('wt', errors.waste_type)} {...bind('waste_type')} defaultValue="">
            <option value="">{t('wtChoose')}</option>
            {WASTE_TYPES.map((w) => <option key={w} value={w}>{tl(`waste.${w}`)}</option>)}
          </select>
        </Field>
        <Field id="qt" label={t('qt')} req help={t('qtHelp')} error={errors.quantity}>
          <input id="qt" inputMode="decimal" autoComplete="off" required placeholder={t('qtPh')} aria-describedby={describedBy('qt', errors.quantity, true)} {...bind('quantity')} />
        </Field>
        <Field id="st" label={t('st')} req error={errors.site}>
          <input id="st" required placeholder={t('stPh')} maxLength={200} aria-describedby={describedBy('st', errors.site)} {...bind('site')} />
        </Field>
        <Field id="dt" label={t('dt')} opt={t('optional')}>
          <input id="dt" type="date" {...bind('ready_from')} />
        </Field>
        <Field id="nt" label={t('nt')} opt={t('optional')}>
          <textarea id="nt" placeholder={t('ntPh')} maxLength={1000} {...bind('notes')} />
        </Field>
      </Sheet>
    </>
  );
}
