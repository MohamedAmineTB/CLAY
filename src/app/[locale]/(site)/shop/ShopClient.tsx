'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { SearchIcon, Field, describedBy } from '@/components/site/ui';
import { useBlurValidation } from '@/components/forms/useBlurValidation';
import { requestQuote } from '@/lib/actions/shop';
import { toast } from '@/lib/toast';

export type Product = { id: string; category: string; texture: string; name: string; spec: string; unit: string; price: number | null; t: number; maker: string; passport: string | null };
type Viewer = { role: 'oil_company' | 'lab' | 'builder'; verified: boolean; email: string } | null;

const CART_KEY = 'clay-cart';
const readCart = (): Record<string, number> => {
  try { const v = JSON.parse(localStorage.getItem(CART_KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
};
const writeCart = (c: Record<string, number>) => { try { localStorage.setItem(CART_KEY, JSON.stringify(c)); } catch { /* private mode */ } };

export function ShopClient({ locale, products, viewer }: { locale: string; products: Product[]; viewer: Viewer }) {
  const t = useTranslations('shop');
  const tl = useTranslations('labels');
  const tg = useTranslations('gate');
  const router = useRouter();
  const [cart, setCart] = useState<Record<string, number>>({});
  const [cat, setCat] = useState('all');
  const [q, setQ] = useState('');
  const [shownT, setShownT] = useState(0);
  const reuseRef = useRef<HTMLParagraphElement>(null);
  const [pending, start] = useTransition();
  const { errors, bind, validate } = useBlurValidation({
    delivery: (v) => (v ? '' : t('dlMsg')),
    email: (v) => (!v ? t('emMsg') : /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v) ? '' : t('emBad')),
  });

  // Cart survives sign-in: it lives in this browser until the quote is sent. Unknown products are dropped.
  useEffect(() => {
    const c = readCart();
    const valid = Object.fromEntries(Object.entries(c).filter(([id, n]) => products.some((p) => p.id === id) && Number.isInteger(n) && n > 0 && n < 100000));
    setCart(valid); // eslint-disable-line react-hooks/set-state-in-effect -- hydrate from browser storage once
  }, [products]);

  const update = (next: Record<string, number>) => { setCart(next); writeCart(next); };
  const tons = Math.round(Object.entries(cart).reduce((a, [id, n]) => a + n * (products.find((p) => p.id === id)?.t ?? 0), 0) * 10) / 10;
  const total = Object.values(cart).reduce((a, b) => a + b, 0);

  // Count-up of "Oil waste this order reuses" (shop.html cartDraw).
  useEffect(() => {
    const el = reuseRef.current; if (!el) return;
    const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const from = shownT, to = tons, st = performance.now(); let raf = 0;
    const step = (now: number) => {
      const k = RM ? 1 : Math.min(1, (now - st) / 600);
      el.textContent = (from + (to - from) * (1 - Math.pow(1 - k, 3))).toFixed(1).replace(/\.0$/, '') + ' t';
      if (k < 1) raf = requestAnimationFrame(step); else setShownT(to);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [tons]); // eslint-disable-line react-hooks/exhaustive-deps -- animate from the last shown value

  const ql = q.trim().toLowerCase();
  const list = products.filter((p) => (cat === 'all' || p.category === cat) && (!ql || `${p.name} ${p.spec}`.toLowerCase().includes(ql)));
  const price = (p: Product) => (p.price == null ? t('onRequest') : t('dzd', { p: new Intl.NumberFormat(locale).format(p.price) }));
  const origin = (p: Product) => (p.passport ? `/${locale}/passport/${p.passport}` : `/${locale}/shop/${p.id}`);

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!viewer) {
      toast(t('signIn'));
      setTimeout(() => router.push(`/${locale}/login?next=/${locale}/shop`), 1400);
      return;
    }
    if (!validate(e.currentTarget)) return;
    if (!total) { toast(t('needOne')); return; }
    if (viewer.role !== 'builder') { toast(t('builderOnly')); return; }
    if (!viewer.verified) { toast(tg('needVerified')); return; }
    const fd = new FormData(e.currentTarget);
    start(async () => {
      const res = await requestQuote({
        delivery: String(fd.get('delivery') ?? ''), email: String(fd.get('email') ?? ''),
        items: Object.entries(cart).map(([productId, qty]) => ({ productId, qty })),
      });
      if (!res.ok) { toast(res.error === 'not_verified' ? tg('needVerified') : res.error === 'wrong_role' ? t('builderOnly') : tg('error')); return; }
      update({});
      toast(t('sent'));
    });
  };

  return (
    <>
      <main className="wrap">
        <section className="phead">
          <div>
            <p className="over">{t('over')}</p>
            <h1 className="h1">{(t.raw('h1') as string[]).map((l, i) => <span key={l} className="ln" data-reveal="glitch" data-d={i ? 130 : undefined}>{l}</span>)}</h1>
          </div>
          <div className="pside"><p className="lede">{t('lede')}</p></div>
        </section>

        <ol className="guide" aria-label={t('guideAria')}>
          {(t.raw('guide') as string[][]).map(([b, s]) => <li key={b}><div><b>{b}</b><span>{s}</span></div></li>)}
        </ol>

        <div className="split">
          <section className="main frame" aria-labelledby="ph">
            <h2 className="sr" id="ph">{t('productsH')}</h2>
            <div className="fbar">
              <label className="search"><span className="sr">{t('searchLabel')}</span><SearchIcon /><input id="q" type="search" placeholder={t('searchPh')} value={q} onChange={(e) => setQ(e.target.value)} /></label>
              <div className="chips" role="group" aria-label={t('catAria')}>
                {['all', 'brick', 'block', 'pave', 'road'].map((c) => <button key={c} className="chip" type="button" aria-pressed={cat === c} onClick={() => setCat(c)}>{c === 'all' ? t('all') : tl(`category.${c}`)}</button>)}
              </div>
            </div>
            <div className="grid" id="grid">
              {list.map((p) => {
                const n = cart[p.id] || 0;
                return (
                  <article key={p.id} className="prod">
                    <div className="visbox"><div className={`vis v-${p.texture}`} role="img" aria-label={`${p.name}`} /><span className="tag t-g">{t('certified')}</span></div>
                    <h3>{p.name}</h3>
                    <p className="by">{p.spec ? `${p.spec} · ` : ''}{t('by', { maker: p.maker })}</p>
                    <div className="price"><p><b>{price(p)}</b> <span className="muted" style={{ fontSize: 14 }}>{t('per', { unit: p.unit })}</span></p><a className="lnk" href={origin(p)}>{t('origin')}</a></div>
                    <button className={`pill ${n ? 'o' : 'f'}`} type="button" onClick={() => { update({ ...cart, [p.id]: n + 1 }); toast(t('added', { name: p.name })); }}>
                      {n ? t('addMore', { n }) : t('add')}
                    </button>
                  </article>
                );
              })}
            </div>
            {products.length === 0 ? <div className="empty"><b>{t('noneB')}</b>{t('noneT')}</div>
              : list.length === 0 ? <div className="empty" id="empty"><b>{t('emptyB')}</b>{t('emptyT')}</div> : null}
          </section>

          <aside className="side" aria-labelledby="qh">
            <div className="panel cart" id="cart" tabIndex={-1}>
              <h2 className="h2" id="qh">{t('quoteH')}</h2>
              <div id="lines">
                {total ? Object.entries(cart).map(([id, n]) => {
                  const p = products.find((x) => x.id === id); if (!p) return null;
                  return (
                    <div key={id} className="line">
                      <div><p style={{ fontWeight: 600 }}>{p.name}</p><p className="hint">{n} × {p.unit}</p></div>
                      <div className="qty">
                        <button type="button" aria-label={t('removeOne', { name: p.name.toLowerCase() })} onClick={() => { const c = { ...cart }; if (n > 1) c[id] = n - 1; else delete c[id]; update(c); }}>−</button>
                        <span>{n}</span>
                        <button type="button" aria-label={t('addOne', { name: p.name.toLowerCase() })} onClick={() => update({ ...cart, [id]: n + 1 })}>+</button>
                      </div>
                    </div>
                  );
                }) : <div className="empty" style={{ padding: '22px 0', textAlign: 'left' }}><b>{t('cartEmptyB')}</b>{t('cartEmptyT')}</div>}
              </div>
              <div style={{ padding: '18px 0 4px' }}><p className="hint">{t('reuse')}</p><p className="reuse" id="reuse" ref={reuseRef}>0 t</p></div>
              <form id="qf" noValidate className="form" style={{ marginTop: 14 }} onSubmit={submit}>
                <Field id="dl" label={t('dl')} req error={errors.delivery}>
                  <input id="dl" required autoComplete="street-address" maxLength={300} placeholder={t('dlPh')} aria-describedby={describedBy('dl', errors.delivery)} {...bind('delivery')} />
                </Field>
                <Field id="qem" label={t('em')} req error={errors.email}>
                  <input id="qem" type="email" required autoComplete="email" maxLength={254} placeholder={t('emPh')} defaultValue={viewer?.email ?? ''} aria-describedby={describedBy('qem', errors.email)} {...bind('email')} />
                </Field>
                <button className="pill f" type="submit" style={{ width: '100%' }} aria-busy={pending || undefined}>{t('request')}</button>
                <p className="hint" style={{ fontSize: 13 }}>{t('note')}</p>
              </form>
            </div>
          </aside>
        </div>
      </main>
      <a className={`pill f qfab${total ? ' on' : ''}`} id="qfab" href="#cart">{t('viewQuote', { n: total })}</a>
    </>
  );
}
