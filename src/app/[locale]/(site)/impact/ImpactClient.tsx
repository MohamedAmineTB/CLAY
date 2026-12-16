'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from '@/lib/toast';

export type Stats = {
  months: { month: string; tons: number }[]; total_t: number; certified: number; by_type: Record<string, number>; by_use: Record<string, number>;
  recycled_batches?: number; in_progress_t?: number;
};

const TYPES = [
  { k: 'cuttings_obm', c: '#0E6B57' }, { k: 'cuttings_wbm', c: '#3fa384' }, { k: 'sludge', c: '#c97a2b' }, { k: 'mud', c: '#1a4f91' },
] as const;
const USES = [{ k: 'bricks', v: 'v-brick' }, { k: 'blocks', v: 'v-block' }, { k: 'road_base', v: 'v-road' }, { k: 'paving', v: 'v-pave' }] as const;
const sp = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const easeOC = (t: number) => 1 - Math.pow(1 - t, 3);

export function ImpactClient({ locale, s12, s6 }: { locale: string; s12: Stats; s6: Stats }) {
  const t = useTranslations('impact');
  const [per, setPer] = useState<12 | 6>(12);
  const s = per === 12 ? s12 : s6;
  const total = Math.round(Number(s.total_t));
  const months = t.raw('months') as string[];
  const v = s.months.map((m) => Math.round(Number(m.tons)));
  const l = s.months.map((m) => months[Number(m.month.slice(5, 7)) - 1]);
  const mx = Math.max(1, ...v);
  const typeT = TYPES.map((x) => ({ ...x, t: Math.round(Number(s.by_type[x.k] ?? 0)) }));
  const typeMax = Math.max(1, ...typeT.map((x) => x.t));
  const useSum = USES.reduce((a, u) => a + Number(s.by_use[u.k] ?? 0), 0);
  const usePct = USES.map((u) => ({ ...u, p: useSum ? Math.round((Number(s.by_use[u.k] ?? 0) / useSum) * 100) : 0 }));

  const k1 = useRef<HTMLParagraphElement>(null), k2 = useRef<HTMLParagraphElement>(null);
  const bars = useRef<HTMLDivElement>(null), trows = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null), dotsec = useRef<HTMLElement>(null);
  const started = useRef(false);

  // Numbers count up, bars and type rows grow (impact.html render()).
  useEffect(() => {
    const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const anim = (el: HTMLElement | null, to: number, suf: string) => {
      if (!el) return;
      if (RM) { el.textContent = sp(to) + suf; return; }
      const from = parseInt(el.textContent?.replace(/\D/g, '') || '0') || 0, st = performance.now();
      const step = (now: number) => { const k = clamp((now - st) / 900); el.textContent = sp(Math.round(from + (to - from) * easeOC(k))) + suf; if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    };
    anim(k1.current, total, ' t'); anim(k2.current, Number(s.certified), '');
    const timers: ReturnType<typeof setTimeout>[] = [];
    const raf = requestAnimationFrame(() => {
      [...(bars.current?.children ?? [])].forEach((b, i) => timers.push(setTimeout(() => { (b.querySelector('i') as HTMLElement).style.height = (v[i] / mx) * 210 + 'px'; }, RM ? 0 : i * 40)));
      [...(trows.current?.children ?? [])].forEach((d, i) => timers.push(setTimeout(() => { (d.querySelector('i') as HTMLElement).style.width = (typeT[i].t / typeMax) * 100 + '%'; }, RM ? 0 : 120 + i * 100)));
    });
    return () => { cancelAnimationFrame(raf); timers.forEach(clearTimeout); };
  }, [per]); // eslint-disable-line react-hooks/exhaustive-deps -- re-run per period, like the prototype

  // Dot field: one dot = 10 t, coloured by waste type (impact.html drawDots/frame).
  useEffect(() => {
    const c = cv.current, sec = dotsec.current; if (!c || !sec) return;
    const ctx = c.getContext('2d'); if (!ctx) return;
    const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const cols: string[] = [];
    typeT.forEach((x) => { for (let i = 0; i < Math.round(x.t / 10); i++) cols.push(x.c); });
    let W = 1, Hh = 1, dpr = 1, start = 0, raf = 0;
    const size = () => { dpr = Math.min(2, devicePixelRatio || 1); const r = c.getBoundingClientRect(); W = r.width; Hh = r.height; c.width = W * dpr; c.height = Hh * dpr; };
    const frame = (now: number) => {
      const n = cols.length;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, Hh);
      if (!n) return;
      const per2 = Math.ceil(Math.sqrt((n * W) / Hh)), rows = Math.ceil(n / per2), sx = W / per2, sy = Hh / rows, r = Math.max(1.5, Math.min(sx, sy) * 0.34);
      const tt = RM ? 1e9 : now - start; let more = false;
      for (let i = 0; i < n; i++) {
        const k = clamp((tt - i * 2.5) / 350); if (k < 1) more = true; if (k <= 0) continue;
        ctx.globalAlpha = k; ctx.fillStyle = cols[i]; ctx.beginPath();
        ctx.arc(((i % per2) + 0.5) * sx, (Math.floor(i / per2) + 0.5) * sy - (1 - easeOC(k)) * 8, r, 0, 6.283); ctx.fill();
      }
      ctx.globalAlpha = 1; if (more) raf = requestAnimationFrame(frame);
    };
    const go = () => { started.current = true; start = performance.now(); raf = requestAnimationFrame(frame); };
    const onResize = () => { size(); if (started.current) raf = requestAnimationFrame(frame); };
    size();
    window.addEventListener('resize', onResize);
    if (started.current) go(); else sec.addEventListener('revealed', go, { once: true });
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', onResize); sec.removeEventListener('revealed', go); };
  }, [per]); // eslint-disable-line react-hooks/exhaustive-deps -- redraw per period

  const copy = async () => {
    const txt = t('summary', { n: per, t: sp(total), c: Number(s.certified) });
    try { await navigator.clipboard.writeText(txt); toast(t('copied')); } catch { toast(txt); }
  };

  return (
    <main>
      <div className="wrap">
        <section className="phead">
          <div>
            <p className="over">{t('over')}</p>
            <h1 className="h1">{(t.raw('h1') as string[]).map((x, i) => <span key={x} className="ln" data-reveal="glitch" data-d={i ? 130 : undefined}>{x}</span>)}</h1>
          </div>
          <div className="pside">
            <p className="lede">{t('lede')}</p>
            <div className="acts">
              <div className="chips" role="group" aria-label={t('periodAria')}>
                <button className="chip" type="button" aria-pressed={per === 12} onClick={() => setPer(12)}>{t('p12')}</button>
                <button className="chip" type="button" aria-pressed={per === 6} onClick={() => setPer(6)}>{t('p6')}</button>
              </div>
              <button className="pill f" type="button" id="copy" onClick={copy}>{t('copy')}</button>
            </div>
            <p><span className="sample">{t('method')}</span></p>
          </div>
        </section>

        <section className="kpis" aria-label={t('kpisAria')}>
          <div className="kpi"><p className="n" id="k1" ref={k1}>0 t</p><p className="c">{t('k1')}</p></div>
          <div className="kpi"><p className="n" id="k2" ref={k2}>0</p><p className="c">{t('k2')}</p></div>
          <div className="kpi"><p className="n">{sp(Number(s.recycled_batches ?? 0))}</p><p className="c">{t('k3')}</p></div>
          <div className="kpi"><p className="n">{sp(Math.round(Number(s.in_progress_t ?? 0)))} t</p><p className="c">{t('k4')}</p></div>
        </section>

        <div className="sec split">
          <section className="main frame" aria-labelledby="mh">
            <div className="fbar"><h2 className="h2" id="mh" style={{ fontSize: 26 }}>{t('monthH')}</h2><p className="hint">{t('monthHint')}</p></div>
            <div className="bars" id="bars" ref={bars} role="img" aria-label={v.length ? t('barsAria', { a: v[0], la: l[0], b: v[v.length - 1], lb: l[l.length - 1] }) : t('monthH')}>
              {v.map((x, i) => <div key={`${per}-${i}`} className="bar"><b>{x}</b><i style={{ height: 0 }} /></div>)}
            </div>
            <div className="blabels" id="blabels" aria-hidden="true">{l.map((x, i) => <span key={`${per}-${i}`}>{x}</span>)}</div>
          </section>
          <section className="side" aria-labelledby="wh">
            <div className="sh"><h2 className="h2" id="wh">{t('inH')}</h2></div>
            <div id="trows" ref={trows} style={{ borderTop: '2px solid var(--ink)' }}>
              {typeT.map((x) => (
                <div key={`${per}-${x.k}`} className="trow"><div className="top3"><p style={{ fontWeight: 600 }}>{t(`types.${x.k}`)}</p><p>{sp(x.t)} t</p></div><div className="trk"><i style={{ background: x.c, width: 0 }} /></div></div>
              ))}
            </div>
          </section>
        </div>

        <section className="sec" aria-labelledby="dh" id="dotsec" ref={dotsec} data-reveal="fade" style={{ paddingTop: 0 }}>
          <div className="sh">
            <h2 className="h2" id="dh">{t('dotsH')}</h2>
            <p className="hint">{(t.raw('legend') as string[]).map((x, i) => <span key={x}><span style={{ color: TYPES[i].c }}>●</span> {x}{i < 3 ? '  ' : ''}</span>)}</p>
          </div>
          <canvas id="dots" ref={cv} role="img" aria-label={t('dotsAria')} />
        </section>
      </div>

      <section className="dark" aria-labelledby="bh">
        <div className="wrap"><div className="sec">
          <div className="sh"><h2 className="h2" id="bh" style={{ fontSize: 'clamp(34px,4vw,56px)' }}>{t('becameH')}</h2><a className="pill w" href={`/${locale}/shop`}>{t('shop')}</a></div>
          <div className="became">
            {usePct.map((u, i) => (
              <div key={u.k} data-reveal="fade" data-d={i ? i * 80 : undefined}>
                <p className="n" data-to={u.p} data-suf="%">{u.p}%</p><p className="muted">{t(`became.${u.k}`)}</p><div className={`vis ${u.v}`} aria-hidden="true" />
              </div>
            ))}
          </div>
        </div></div>
      </section>
    </main>
  );
}
