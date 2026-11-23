'use client';

import dynamic from 'next/dynamic';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Tag, Chev, SearchIcon } from '@/components/site/ui';
import { toggleBatchRequest } from '@/lib/actions/lab';
import { toast } from '@/lib/toast';

export type Offer = { id: string; code: string; waste: string; qty: number; cert: boolean; oil: number | null; use: string | null; site: string;
  wasteCode: string | null; d: number | null; lat: number | null; lng: number | null; requested: boolean };

const WasteMap = dynamic(() => import('./WasteMap'), { ssr: false });

const KIND: Record<string, 'cut' | 'mud' | 'sl'> = {
  cuttings_obm: 'cut', cuttings_wbm: 'cut', drilling_mud: 'mud', sludge_tank_bottoms: 'sl', sludge_separator: 'sl',
};

export function MarketClient({ locale, verified, offers, plant }: { locale: string; verified: boolean; offers: Offer[]; plant: [number, number] | null }) {
  const t = useTranslations('market');
  const tl = useTranslations('labels');
  const tg = useTranslations('gate');
  const router = useRouter();
  const [kind, setKind] = useState<'all' | 'cut' | 'mud' | 'sl'>('all');
  const [certOnly, setCertOnly] = useState(false);
  const [q, setQ] = useState('');
  const [view, setView] = useState<'list' | 'map'>('list');
  const [hot, setHot] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const ql = q.trim().toLowerCase();
  const shown = offers.filter((o) => (kind === 'all' || KIND[o.waste] === kind) && (!certOnly || o.cert) && (!ql || `${o.code} ${tl(`waste.${o.waste}`)} ${o.site}`.toLowerCase().includes(ql)));

  const toggle = (o: Offer) => {
    if (!verified) { toast(tg('needVerified')); return; }
    start(async () => {
      const res = await toggleBatchRequest({ batchId: o.id, request: !o.requested });
      if (!res.ok) { toast(res.error === 'not_verified' ? tg('needVerified') : tg('error')); return; }
      toast(res.data.requested ? t('requested', { id: o.code }) : t('cancelled', { id: o.code }));
      router.refresh();
    });
  };
  const b = (c: React.ReactNode) => <b>{c}</b>;

  return (
    <>
      <section className="phead">
        <div>
          <p className="over">{t('over')}</p>
          <h1 className="h1">{(t.raw('h1') as string[]).map((l, i) => <span key={l} className="ln" data-reveal="glitch" data-d={i ? 130 : undefined}>{l}</span>)}</h1>
        </div>
        <div className="pside">
          <p className="lede">{t('lede')}</p>
          <p className="hint">{plant ? t('approx') : t('noPlant')}</p>
        </div>
      </section>

      <section aria-labelledby="lh">
        <h2 className="sr" id="lh">{t('listH')}</h2>
        <div className="frame">
          <div className="fbar">
            <label className="search"><span className="sr">{t('searchLabel')}</span><SearchIcon /><input id="q" type="search" placeholder={t('searchPh')} value={q} onChange={(e) => setQ(e.target.value)} /></label>
            <div className="chips" role="group" aria-label={t('kindAria')}>
              {(['all', 'cut', 'mud', 'sl'] as const).map((k) => <button key={k} className="chip" type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>{t(k)}</button>)}
              <button className="chip" type="button" aria-pressed={certOnly} id="cert" onClick={() => setCertOnly((c) => !c)}>{t('certOnly')}</button>
            </div>
            <div className="seg" role="group" aria-label={t('viewAria')}>
              <button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')}>{t('list')}</button>
              <button type="button" aria-pressed={view === 'map'} onClick={() => setView('map')}>{t('map')}</button>
            </div>
          </div>
          <p className="hint" id="cnt" style={{ padding: '12px 20px 0' }} aria-live="polite">{t('count', { n: shown.length })}</p>
          {view === 'list' ? (
            <div id="items" onMouseLeave={() => setHot(null)}>
              {shown.map((o) => (
                <article key={o.id} className={`item${hot === o.id ? ' hot' : ''}`} data-id={o.code} onMouseOver={() => setHot(o.id)}>
                  <div>
                    <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}><span className="id">{o.code}</span><Tag status={o.cert ? 'certified' : 'waiting_lab'} label={tl(`status.${o.cert ? 'certified' : 'waiting_lab'}`)} /></div>
                    <h3>{tl(`waste.${o.waste}`)}</h3>
                    <p className="facts">
                      <span>{o.d != null ? t.rich('away', { d: o.d, b }) : t('awayUnknown')}</span>
                      <span>{t.rich('oilLeft', { v: o.oil != null ? `${Number(o.oil)} %` : tl('notTested'), b })}</span>
                      <span>{t.rich('bestFor', { v: o.use ? tl(`useShort.${o.use}`) : tl('notTested'), b })}</span>
                      <span>{o.site}</span>
                    </p>
                    <p className="facts">
                      <span>{t.rich('wasteCode', { v: o.wasteCode ?? '[code]', b })}</span>
                      <span>{t.rich('report', { v: o.cert ? t('ready') : t('pending'), b })}</span>
                      <span>{t.rich('hazard', { v: o.cert ? t('checked') : t('toCheck'), b })}</span>
                    </p>
                  </div>
                  <div className="go2">
                    <p className="qbig">{o.qty} t</p>
                    <button className={`pill ${o.requested ? 'k' : 'f'} sm`} type="button" aria-busy={pending || undefined} onClick={() => toggle(o)}>{o.requested ? t('cancelReq') : t('request')}</button>
                    <a className="lnk" href={`/${locale}/company/batches/${o.id}`}>{t('details')} <Chev /></a>
                  </div>
                </article>
              ))}
              {shown.length === 0 ? <div className="empty" id="empty"><b>{t('emptyB')}</b>{t('emptyT')}</div> : null}
            </div>
          ) : (
            <div className="mapwrap" id="mapv">
              <WasteMap offers={shown} plant={plant} hot={hot} labels={{ aria: t('mapAria'), plant: t('yourPlant') }} />
              <div className="legend">
                <span><i style={{ background: '#0E6B57' }} />{t('legCert')}</span>
                <span><i style={{ background: '#c97a2b' }} />{t('legWait')}</span>
                <span><i style={{ background: '#111' }} />{t('legPlant')}</span>
                <span>{t('legRings')}</span>
              </div>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
