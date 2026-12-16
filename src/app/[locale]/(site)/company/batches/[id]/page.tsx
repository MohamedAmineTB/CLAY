import type { Metadata } from 'next';
import QRCode from 'qrcode';
import { z } from 'zod';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { createClient } from '@/lib/supabase/server';
import { requireArea, PendingBanner } from '@/lib/guards';
import { Tag, type BatchStatus } from '@/components/site/ui';
import { BatchActions, RouteFill, CopyButton } from './BatchClient';
import '@/styles/batch.css';
import { siteUrl } from '@/lib/site';

export const metadata: Metadata = { title: 'Batch — C.L.A.Y.' };

type Ev = { step: Step; at: string; note: string | null; truck_loads: number | null };
type Step = 'listed' | 'lab_tested' | 'recycler_found' | 'on_the_road' | 'at_plant' | 'recycled';
type Detail = {
  id: string; public_code: string; waste_type: string; quantity_t: number; status: BatchStatus; notes: string | null;
  is_owner: boolean; is_lab: boolean; limited?: boolean; company: string;
  site: { name: string } | null;
  lab: { name: string; distance_km: number | null } | null;
  certificate: { cert_number: string; oil_before_pct: number; oil_after_pct: number; heavy_metals: 'within' | 'above'; treatment: string; safe_use: string; signed_at: string; signed_by: string | null } | null;
  passport: { code: string; status: string; recycled_content_pct: number | null } | null;
  events: Ev[];
};

const STEPS: Step[] = ['listed', 'lab_tested', 'recycler_found', 'on_the_road', 'at_plant', 'recycled'];
const TICK = <svg viewBox="0 0 12 12" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 6.5l2.6 2.5L10 3" /></svg>;
const LOCK_OPEN = <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 7.5-2" /></svg>;
const LOCK = <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>;

export default async function BatchPage({ params }: PageProps<'/[locale]/company/batches/[id]'>) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const { account, panel } = await requireArea(locale, 'any', `/${locale}/company/batches/${id}`);
  if (panel) return panel;
  const t = await getTranslations('batch');
  const tl = await getTranslations('labels');

  const supabase = await createClient();
  const valid = z.uuid().safeParse(id).success;
  const { data, error } = valid ? await supabase.rpc('batch_detail', { p_batch: id }) : { data: null, error: null };
  if (error) throw new Error(`batch_detail failed: ${error.message}`);
  const b = data as Detail | null;
  if (!b) {
    return (
      <main className="wrap"><section className="gatep"><h1 className="h1" style={{ fontSize: 'clamp(40px,5vw,64px)' }}>404</h1><p className="lede">{t('notFound')}</p>
        <div className="acts"><a className="pill f" href={`/${locale}${account.role === 'lab' ? '/lab' : '/company'}`}>{account.role === 'lab' ? t('crumbLab') : t('crumb')}</a></div></section></main>
    );
  }

  const fmtDate = (s: string) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(s));
  const isToday = (s: string) => new Date(s).toDateString() === new Date().toDateString();
  const evFor = (s: Step) => [...b.events].reverse().find((e) => e.step === s);
  const maxIdx = Math.max(...b.events.map((e) => STEPS.indexOf(e.step)), 0);
  const nowIdx = Math.min(maxIdx + 1, 5);
  const allDone = maxIdx === 5;
  const fraction = allDone ? 1 : nowIdx / 5;
  const trucks = b.events.reduce((a, e) => a + (e.truck_loads ?? 0), 0);
  const listedAt = evFor('listed')?.at ?? b.events[0]?.at;
  const recycledAt = evFor('recycled')?.at;
  const days = listedAt ? Math.max(0, Math.round((new Date(recycledAt ?? new Date()).getTime() - new Date(listedAt).getTime()) / 86400000)) : null;
  const c = b.certificate;
  const use = c?.safe_use ?? null;
  const safe = c && use !== 'none';

  const stopText = (s: Step) => {
    switch (s) {
      case 'listed': return t('stepText.listed', { q: Number(b.quantity_t), site: b.site?.name ?? '' });
      case 'lab_tested': return c ? (safe ? t('stepText.lab_tested', { use: tl(`use.${use}`).toLowerCase() }) : tl('status.disposal')) : '';
      case 'recycler_found': return b.lab ? `${b.lab.name}${b.lab.distance_km != null ? `, ${b.lab.distance_km} km` : ''}` : '';
      case 'on_the_road': return trucks ? t('stepText.on_the_road', { n: trucks }) : '';
      default: return t(`stepText.${s}`);
    }
  };

  const site = siteUrl();
  const qr = b.passport ? await QRCode.toDataURL(`${site}/${locale}/passport/${b.passport.code}`, { margin: 1, width: 224, color: { dark: '#111111', light: '#ffffff' } }) : null;
  const statusTags: BatchStatus[] = c && b.status !== 'certified' && b.status !== 'disposal' ? ['certified', b.status] : [b.status];
  const back = account.role === 'lab' ? { href: `/${locale}/lab`, label: t('crumbLab') } : { href: `/${locale}/company`, label: t('crumb') };
  const seal = (t.raw('seal') as string).split('<br>');

  return (
    <main className="pg-batch">
      <div className="wrap">
        {account.status !== 'verified' ? <PendingBanner locale={locale} /> : null}
        <nav className="crumb" aria-label="Breadcrumb"><a href={back.href}>{back.label}</a> <span className="muted">/ {b.public_code}</span></nav>
        <section className="phead" style={{ paddingTop: 16 }}>
          <div>
            <p className="over">{tl(`waste.${b.waste_type}`)} · {Number(b.quantity_t)} t</p>
            <h1 className="h1"><span className="ln" data-reveal="glitch">{t('h1')}</span><span className="ln" data-reveal="glitch" data-d="130">{b.public_code}.</span></h1>
          </div>
          <div className="pside">
            <div className="acts">{statusTags.map((s) => <Tag key={s} status={s} label={tl(`status.${s}`)} />)}</div>
            <p className="lede">
              {b.site?.name ? t('ledeFrom', { site: b.site.name }) + ' ' : ''}
              {b.lab ? t('ledeLab', { lab: b.lab.name }) : t('ledeWaiting')}
            </p>
            <div className="acts">
              {c ? <a className="pill f" href="#cert">{t('viewCert')}</a> : null}
              <CopyButton code={b.public_code} label={t('copy')} done={t('copied', { id: b.public_code })} fail={t('copyFail', { id: b.public_code })} />
            </div>
          </div>
        </section>

        <section className="sec" aria-labelledby="th" style={{ paddingTop: 8 }}>
          <div className="sh"><h2 className="h2" id="th">{t('whereNow')}</h2><p className="hint">{t('stepOf', { n: allDone ? 6 : nowIdx + 1 })}</p></div>
          <RouteFill fraction={fraction}>
            {STEPS.map((s, i) => {
              const ev = evFor(s);
              const done = i <= maxIdx && (ev || i < maxIdx);
              const now = !allDone && i === nowIdx;
              return (
                <div key={s} className={`stop${done ? ' done' : ''}${now ? ' now' : ''}`} aria-current={now ? 'step' : undefined}>
                  <div className="dot">{done ? TICK : null}</div>
                  <h3>{t(`steps.${s}`)}</h3>
                  <p>{done || now ? stopText(s) : s === 'at_plant' || s === 'recycled' ? t(`stepText.${s}`) : ''}</p>
                  <p className="when">{ev ? (isToday(ev.at) ? t('today') : fmtDate(ev.at)) : t('expected')}</p>
                </div>
              );
            })}
          </RouteFill>
          {b.is_lab && account.status === 'verified' && (b.status === 'certified' || b.status === 'on_the_road' || b.status === 'at_plant') ? (
            <BatchActions batchId={b.id} code={b.public_code} status={b.status} />
          ) : null}
        </section>

        <div className="sec split" style={{ paddingTop: 12 }}>
          <section className="main" id="cert" aria-labelledby="ch">
            <div className="sh"><h2 className="h2" id="ch">{t('certH')}</h2><p className="hint">{t('certSigned')}</p></div>
            {c ? (
              <>
                <div className="cert">
                  <div className="hd"><span>{t('certificate')} <span className="id">{c.cert_number}</span></span><span className="muted">{t('testedBy', { date: fmtDate(c.signed_at), lab: b.lab?.name ?? '' })}</span></div>
                  <div className="cgrid">
                    <div><p className="k">{t('oilBefore')}</p><p className="v">{Number(c.oil_before_pct)} %</p></div>
                    <div><p className="k">{t('oilAfter')}</p><p className="v" style={{ color: 'var(--g)' }}>{Number(c.oil_after_pct)} %</p>
                      <div className="lim" role="img" aria-label={t('limitAria')}><span className="lbar"><i style={{ width: '0%' }} /></span><span>{t.rich('limit', { strong: (x) => <strong>{x}</strong> })}</span></div></div>
                    <div><p className="k">{t('metals')}</p><p className="v">{tl(`metals.${c.heavy_metals}`)}</p><p className="lim2">{t('standard')}</p></div>
                    <div><p className="k">{t('treatment')}</p><p className="v">{tl(`treatment.${c.treatment}`)}</p></div>
                  </div>
                  <div className="verdict">
                    {safe ? (
                      <svg viewBox="0 0 24 24" fill="none" stroke="#0E6B57" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="M7.5 12.5l3 3 6-7" /></svg>
                    ) : (
                      <svg viewBox="0 0 24 24" fill="none" stroke="#b3261e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="M8.5 8.5l7 7M15.5 8.5l-7 7" /></svg>
                    )}
                    <div className="vtxt">
                      <p style={{ fontWeight: 700, fontSize: 18 }}>{safe ? t('safe', { use: tl(`use.${use}`).toLowerCase() }) : t('unsafe')}</p>
                      {c.signed_by ? <p className="muted" style={{ marginTop: 4 }}>{t('signedBy', { name: c.signed_by })}</p> : null}
                    </div>
                  </div>
                  {safe ? <div className="seal" aria-hidden="true">{seal[0]}<br />{seal[1]}</div> : null}
                </div>
                <div className="acts" style={{ marginTop: 14 }}><a className="pill k" href={`/api/certificates/${b.id}?locale=${locale}`} download>{t('pdf')}</a></div>
              </>
            ) : (
              <div className="frame"><div className="empty"><b>{t('certH')}</b>{t('certNone')}</div></div>
            )}
          </section>
          <aside className="side" aria-labelledby="ih">
            <div className="sh"><h2 className="h2" id="ih">{t('details')}</h2></div>
            <dl className="facts2" style={{ borderTop: '2px solid var(--ink)' }}>
              <div><dt>{t('amount')}</dt><dd>{Number(b.quantity_t)} t</dd></div>
              <div><dt>{t('truckLoads')}</dt><dd>{trucks || '—'}</dd></div>
              <div><dt>{t('distance')}</dt><dd>{b.lab?.distance_km != null ? `${b.lab.distance_km} km` : '—'}</dd></div>
              <div><dt>{t('recycler')}</dt><dd>{b.lab?.name ?? '—'}</dd></div>
              <div><dt>{t('becomes')}</dt><dd>{safe ? tl(`use.${use}`) : '—'}</dd></div>
              <div><dt>{t('price')}</dt><dd>{t('priceVal')}</dd></div>
            </dl>
          </aside>
        </div>

        <section className="sec" aria-labelledby="pph" style={{ paddingTop: 8 }}>
          <div className="sh"><h2 className="h2" id="pph">{t('passH')}</h2><p className="hint">{t('passHint')}</p></div>
          <div className="pass">
            <div className="pl">
              <p className="hint">{t('passFor')}</p>
              {b.passport ? (
                <>
                  <p className="pid">{b.passport.code}</p>
                  <div className="prow">
                    <a className="qr" href={`/${locale}/passport/${b.passport.code}`} style={{ borderStyle: 'solid', padding: 4 }}>
                      {/* eslint-disable-next-line @next/next/no-img-element -- generated data URL */}
                      <img src={qr ?? ''} alt={t('qrAria')} width={100} height={100} />
                    </a>
                    <dl className="pfacts">
                      <dt>{t('recycled')}</dt><dd>{b.passport.recycled_content_pct != null ? `${Number(b.passport.recycled_content_pct)} %` : '—'}</dd>
                      <dt>{t('source')}</dt><dd>{b.public_code}</dd>
                      <dt>{t('labCert')}</dt><dd>{c?.cert_number ?? '—'}</dd>
                      <dt>{t('madeBy')}</dt><dd>{b.lab?.name ?? '—'}</dd>
                      <dt>{t('status')}</dt><dd>{t(`passStatus.${b.passport.status}`)}</dd>
                    </dl>
                  </div>
                </>
              ) : (
                <p className="lede" style={{ marginTop: 12 }}>{t('passNone')}</p>
              )}
            </div>
            <div className="pr">
              <p style={{ fontWeight: 700 }}>{t('who')}</p>
              <ul className="acc">
                {(t.raw('acc') as string[][]).map(([h, s], i) => (
                  <li key={h} className={i === 0 ? 'open' : 'lock'}>{i === 0 ? LOCK_OPEN : LOCK}<div>{h}<small>{s}</small></div></li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      </div>

      <section className="dark" aria-labelledby="imh">
        <div className="wrap"><div className="sec">
          <div className="sh"><h2 className="h2" id="imh" style={{ fontSize: 'clamp(34px,4vw,56px)' }}>{t('outH')}</h2><a className="pill w" href={`/${locale}/impact`}>{t('seeImpact')}</a></div>
          <div className="kpis">
            <div className="kpi" data-reveal="fade"><p className="n" data-to={Number(b.quantity_t)} data-suf=" t">{Number(b.quantity_t)} t</p><p className="c">{t('kept')}</p></div>
            <div className="kpi" data-reveal="fade" data-d="90"><p className="n">{maxIdx + 1} / {STEPS.length}</p><p className="c">{t('willBe')}</p></div>
            <div className="kpi" data-reveal="fade" data-d="180"><p className="n">{days ?? '—'}</p><p className="c">{recycledAt ? t('co2') : t('co2SoFar')}</p></div>
          </div>
        </div></div>
      </section>
    </main>
  );
}
