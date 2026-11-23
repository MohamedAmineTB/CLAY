import 'server-only';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { getAccount, type Account, type Role } from '@/lib/auth';

export type Area = 'company' | 'lab' | 'any' | 'admin';

const AREA_ROLES: Record<Exclude<Area, 'admin'>, Role[]> = {
  company: ['oil_company'],
  lab: ['lab'],
  any: ['oil_company', 'lab'],
};

export const ROLE_HOME: Record<Role, string> = { oil_company: '/company', lab: '/lab', builder: '/shop' };

const LOCK = (
  <svg viewBox="0 0 24 24" aria-hidden="true" style={{ width: 30, height: 30, fill: 'none', stroke: '#0E6B57', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' }}>
    <rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" />
  </svg>
);

/**
 * Server-side area check for a page. Not signed in: redirect to /login (with a safe `next`).
 * Wrong role: returns the prototype's "Not your area" panel to render instead of the page.
 */
export async function requireArea(locale: string, area: Area, nextPath: string): Promise<{ account: Account; panel: null } | { account: Account; panel: React.ReactNode }> {
  const account = await getAccount();
  if (!account) redirect(`/${locale}/login?next=${encodeURIComponent(nextPath)}`);
  const allowed = area === 'admin' ? account.isAdmin : AREA_ROLES[area].includes(account.role) || (area === 'any' && account.isAdmin);
  if (allowed) return { account, panel: null };

  const t = await getTranslations('gate');
  return {
    account,
    panel: (
      <main className="wrap">
        <section className="gatep" aria-labelledby="gt">
          {LOCK}
          <h1 className="h1" id="gt" style={{ fontSize: 'clamp(40px,5vw,64px)' }}>{t('wrongTitle')}</h1>
          <p className="lede">{t('wrongText', { area: t(`area.${area}`), role: t(`role.${account.role}`) })}</p>
          <div className="acts"><a className="pill f" href={`/${locale}${ROLE_HOME[account.role]}`}>{t('goArea')}</a></div>
          <p className="hint">{t('why')}</p>
        </section>
      </main>
    ),
  };
}

/** Amber banner for accounts that are not verified yet (app.js `.pend`). */
export async function PendingBanner({ locale }: { locale: string }) {
  const t = await getTranslations('gate');
  return (
    <div className="pend" role="status">
      <b>{t('pendingB')}</b> {t('pendingT')} <a href={`/${locale}/account`}>{t('pendingLink')}</a>
    </div>
  );
}
