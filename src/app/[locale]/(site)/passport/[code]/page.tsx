import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { createClient } from '@/lib/supabase/server';
import { allow, clientIp } from '@/lib/ratelimit';
import '@/styles/batch.css';

export const metadata: Metadata = { title: 'Brick passport — C.L.A.Y.', robots: { index: false } };

type Pub = {
  code: string; status: string; recycled_content_pct: number | null; batch_code: string; waste_type: string;
  product: { name_en: string; name_fr: string } | null; maker: string | null;
  certificate: { cert_number: string; heavy_metals: string; treatment: string; safe_use: string; signed_at: string; lab: string } | null;
  events: { step: string; at: string }[];
};

/** Public brick passport (opened from the QR code). Shows only the public fields returned by passport_public(). */
export default async function PassportPage({ params }: PageProps<'/[locale]/passport/[code]'>) {
  const { locale, code } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('passport');
  const tb = await getTranslations('batch');
  const tl = await getTranslations('labels');
  const tg = await getTranslations('gate');

  const ok = /^CLAY-BP-[0-9A-Z-]{1,20}$/i.test(code);
  const limited = !allow(`passport:${await clientIp()}`, 60, 60_000);
  let p: Pub | null = null;
  if (ok && !limited) {
    const supabase = await createClient();
    const { data } = await supabase.rpc('passport_public', { p_code: code });
    p = data as Pub | null;
  }
  if (!p) {
    return (
      <main className="wrap"><section className="gatep"><p className="over">{t('over')}</p><h1 className="h1" style={{ fontSize: 'clamp(40px,5vw,64px)' }}>{t('notFoundH')}</h1>
        <p className="lede">{limited ? tg('error') : t('notFoundT')}</p></section></main>
    );
  }
  const fmt = (s: string) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(s));
  const c = p.certificate;
  const safe = c && c.safe_use !== 'none';

  return (
    <main className="wrap pg-batch">
      <section className="phead">
        <div>
          <p className="over">{t('over')}</p>
          <h1 className="h1"><span className="ln" data-reveal="glitch">{t('h1')}</span><span className="ln" data-reveal="glitch" data-d="130">{p.code}.</span></h1>
        </div>
        <div className="pside"><p className="lede">{t('lede')}</p></div>
      </section>
      <div className="pass">
        <div className="pl">
          <p className="hint">{tb('passFor')}</p>
          <p className="pid">{p.code}</p>
          <dl className="pfacts" style={{ marginTop: 18 }}>
            <dt>{t('waste')}</dt><dd>{tl(`waste.${p.waste_type}`)}</dd>
            <dt>{t('verdict')}</dt><dd>{c ? (safe ? tb('safe', { use: tl(`use.${c.safe_use}`).toLowerCase() }) : tb('unsafe')) : t('unknown')}</dd>
            <dt>{t('treated')}</dt><dd>{c ? tl(`treatment.${c.treatment}`) : t('unknown')}</dd>
            <dt>{t('lab')}</dt><dd>{c?.lab ?? t('unknown')}</dd>
            <dt>{t('cert')}</dt><dd>{c?.cert_number ?? t('unknown')}</dd>
            <dt>{t('maker')}</dt><dd>{p.maker ?? t('unknown')}</dd>
            <dt>{t('product')}</dt><dd>{p.product ? (locale === 'fr' ? p.product.name_fr : p.product.name_en) : t('unknown')}</dd>
            <dt>{t('recycled')}</dt><dd>{p.recycled_content_pct != null ? `${Number(p.recycled_content_pct)} %` : '[value] %'}</dd>
            <dt>{tb('source')}</dt><dd>{p.batch_code}</dd>
            <dt>{tb('status')}</dt><dd>{tb(`passStatus.${p.status}`)}</dd>
          </dl>
        </div>
        <div className="pr">
          <p style={{ fontWeight: 700 }}>{t('route')}</p>
          <ul className="acc">
            {p.events.map((e, i) => (
              <li key={`${e.step}-${i}`} className="open">
                <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M8 12.5l2.5 2.5L16 9.5" /></svg>
                <div>{tb(`steps.${e.step}`)}<small>{fmt(e.at)}</small></div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </main>
  );
}
