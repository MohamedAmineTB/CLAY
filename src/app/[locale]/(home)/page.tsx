import { getTranslations, setRequestLocale } from 'next-intl/server';
import IsoField, { type IsoLabels } from '@/components/home/IsoField';
import RigScene, { type RigLabels } from '@/components/home/RigScene';
import HomeMotion from '@/components/home/HomeMotion';
import { LogoMark } from '@/components/LogoMark';

type Step = { h: string; p: string };
type Card = { h: string[]; p: string };
type Role = { h: string; p: string; cta: string };

const CARD_ICONS = [
  <svg key="0" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v5" /><path d="M8 7h8l-1.5 7h-5z" /><path d="M6 22l3.5-8h5L18 22" /><path d="M10.5 18h3" /></svg>,
  <svg key="1" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c3.5 4.6 6 7.6 6 11a6 6 0 0 1-12 0c0-3.4 2.5-6.4 6-11z" /><path d="M9 15a3 3 0 0 0 3 3" /></svg>,
  <svg key="2" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 9c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2" /><path d="M2 14c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2" /><path d="M2 19c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2" /></svg>,
  <svg key="3" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6" /><path d="M8.5 14.5l2.5 2.5 4.5-5" /></svg>,
  <svg key="4" viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="1" /><path d="M2 9.3h20M2 14.6h20" /><path d="M12 4v5.3M7 9.3v5.3M17 9.3v5.3M12 14.6V20" /></svg>,
];

export default async function HomePage({ params }: PageProps<'/[locale]'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('home');
  const tc = await getTranslations('common');
  const other = locale === 'fr' ? 'en' : 'fr';
  const L = (p: string) => `/${locale}${p}`;

  const hl = t.raw('hl') as string[];
  const big = t.raw('big') as string[];
  const intro = t.raw('intro') as string[];
  const nums = t.raw('nums') as string[];
  const howT = t.raw('howT') as string[];
  const steps = t.raw('steps') as Step[];
  const lead = t.raw('lead') as string[];
  const ps = t.raw('ps') as string[];
  const cards = t.raw('cards') as Card[];
  const roles = t.raw('roles') as Role[];
  const pins = t.raw('pins') as string[];
  const roleHref = [L('/company'), L('/lab'), L('/shop')];

  return (
    <>
      <div className="hwrap">
        <section className="hero" id="top">
          <div className="gwrap"><canvas id="tank" aria-hidden="true" /></div>
          <div className="hf">
            <a href="#top" className="logo ent" aria-label={tc('logoAria')}>
              <LogoMark />
              C.L.A.Y.
            </a>
            <nav aria-label={tc('mainNav')}>
              <ul className="vnav">
                <li><a className="ent" href="#how">{t('nav.how')}</a></li>
                <li><a className="ent" href="#about">{t('nav.about')}</a></li>
                <li><a className="ent" href="#start">{t('nav.start')}</a></li>
                <li><a className="ent" href={L('/login')}>{t('nav.signIn')}</a></li>
                <li><a className="ent" href={`/${other}`} lang={other} hrefLang={other}>{t('nav.otherLang')}</a></li>
              </ul>
            </nav>
            <div className="copy">
              <p className="over ent">{t('over')}</p>
              <h1 className="hl">{hl.map((s) => <span key={s} className="ln ent">{s}</span>)}</h1>
              <p className="lede ent">{t('lede')}</p>
              <div className="btns ent">
                <a className="pill f" href="#start">{t('getStarted')}</a>
                <a className="pill o" href="#how">{t('seeHow')}</a>
              </div>
              <p className="roles-q ent">
                {t('rolesQ.im')} <a href={L('/company')}>{t('rolesQ.company')}</a> · <a href={L('/lab')}>{t('rolesQ.lab')}</a> · <a href={L('/shop')}>{t('rolesQ.builder')}</a>
              </p>
            </div>
          </div>
          <button className="shint" type="button" id="shint" aria-label={t('scrollHint')}>
            <span className="mouse" aria-hidden="true" />
            <svg className="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
            <span className="t-mouse">{t('scrollHint')}</span>
            <span className="t-touch">{t('swipeHint')}</span>
          </button>
          <button className="pause" type="button" id="pause" aria-pressed="false">{t('pause')}</button>
        </section>
      </div>
      <div className="hz" aria-hidden="true" />

      <section className="stats" id="about" aria-label={t('statsAria')}>
        <div className="pin">
          <div className="ph ent"><i><IsoField labels={t.raw('iso') as IsoLabels} /></i></div>
          <h2 className="big">{big.map((s) => <span key={s} className="ln ent">{s}</span>)}</h2>
        </div>
        <div className="col">
          <div className="intro ent">
            <p>{intro[0]}</p>
            <p>{intro[1]}</p>
            <div className="links"><a href="#how">{t('seeHow')}</a><a href="#start">{t('getStarted')}</a></div>
          </div>
          <ul className="nums">
            <li className="ent"><div className="n" data-to="60" data-suf="M t">60M t</div><div className="c">{nums[0]}</div></li>
            <li className="ent"><div className="n" data-to="50" data-suf="%">50%</div><div className="c">{nums[1]}</div></li>
            <li className="ent"><div className="n">&lt;1%</div><div className="c">{nums[2]}</div></li>
            <li className="ent"><div className="n" data-to="3">3</div><div className="c">{nums[3]}</div></li>
            <li className="ent"><div className="n">24/7</div><div className="c">{nums[4]}</div></li>
          </ul>
          <p className="src">{t('src')}</p>
        </div>
      </section>

      <section className="how" id="how" aria-labelledby="howh">
        <div className="howin">
          <div className="howhead">
            <h2 id="howh" className="howt">{howT.map((s) => <span key={s} className="ln">{s}</span>)}</h2>
            <p className="howl">{t('howL')}</p>
          </div>
          <ol className="steps">
            {steps.map((s, i) => (
              <li key={s.h} className="step"><span className="let" aria-hidden="true">{'CLAY'[i]}</span><h3>{s.h}</h3><p>{s.p}</p></li>
            ))}
          </ol>
        </div>
      </section>

      <section className="track" id="process" aria-label={t('processAria')}>
        <div className="scene">
          <div className="band" />
          <div className="giant" aria-hidden="true">{t('giant')}</div>
          <RigScene labels={t.raw('rig') as RigLabels} />
          <p className="readout" aria-hidden="true"><b>00</b> T/H</p>
          <div className="strip">
            <div className="lead">
              <h2>{lead.map((s) => <span key={s} className="ln">{s}</span>)}</h2>
              <div className="ps"><p>{ps[0]}</p><p>{ps[1]}</p></div>
            </div>
            <div className="cards">
              {cards.map((c, i) => (
                <article key={c.p} className="card">
                  {CARD_ICONS[i]}
                  <h3>{c.h.map((s) => <span key={s} className="ln">{s}</span>)}</h3>
                  <p>{c.p}</p>
                </article>
              ))}
            </div>
          </div>
          <a className="spill" href="#start">{t('getStarted')}</a>
        </div>
      </section>

      <section className="start" id="start" aria-labelledby="sth">
        <div className="howin">
          <h2 id="sth" className="howt"><span className="ln">{t('startT')}</span></h2>
          <p className="howl">{t('startL.before')}<a href={L('/signup')}>{t('startL.link')}</a>{t('startL.after')}</p>
          <ul className="roles">
            {roles.map((r, i) => (
              <li key={r.h}><div><h3>{r.h}</h3><p>{r.p}</p></div><a className="pill f" href={roleHref[i]}>{r.cta}</a></li>
            ))}
          </ul>
        </div>
      </section>

      <footer className="foot">
        <p>{t('footer')}</p>
        <nav aria-label={tc('footerNav')}>
          <a href={L('/company')}>{t('footNav.company')}</a>
          <a href={L('/lab')}>{t('footNav.lab')}</a>
          <a href={L('/shop')}>{t('footNav.shop')}</a>
          <a href={L('/impact')}>{t('footNav.impact')}</a>
          <a href={`/${other}`} lang={other} hrefLang={other}>{t('footNav.otherLang')}</a>
        </nav>
      </footer>

      <HomeMotion pin1={pins[0]} pin2={pins[1]} pin3={pins[2]} pauseLabel={t('pause')} playLabel={t('play')} />
    </>
  );
}
