'use client';

import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { usePathname } from '@/i18n/navigation';
import { LogoMark } from '@/components/LogoMark';
import { signOut } from '@/lib/actions/auth';

export type HeaderAccount = { org: string; email: string; verified: boolean } | null;

const NAV = [
  ['/', 'home', ''],
  ['/company', 'company', 'company'],
  ['/lab', 'lab', 'lab'],
  ['/shop', 'shop', 'shop'],
  ['/impact', 'impact', 'impact'],
] as const;

/** Which top-level nav item a path belongs to (mirrors body[data-nav] in the prototype). */
function section(path: string): string {
  if (path.startsWith('/company')) return 'company';
  if (path.startsWith('/lab')) return 'lab';
  if (path.startsWith('/shop') || path.startsWith('/passport')) return 'shop';
  if (path.startsWith('/impact')) return 'impact';
  return '';
}

/** Header from design-reference/app.js, with the real session passed in by the server. */
export function SiteHeader({ account }: { account: HeaderAccount }) {
  const t = useTranslations('common');
  const locale = useLocale();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const other = locale === 'fr' ? 'en' : 'fr';
  const current = section(pathname);
  const L = (p: string) => (p === '/' ? `/${locale}` : `/${locale}${p}`);

  return (
    <header className="top">
      <div className="wrap">
        <a className="logo" href={L('/')} aria-label={t('logoAria')}>
          <LogoMark />
          <b>C.L.A.Y.</b>
          <small>{t('tagline')}</small>
        </a>
        <button className="menu-btn pill k sm" type="button" aria-expanded={open} aria-controls="nav" onClick={() => setOpen((o) => !o)}>
          {open ? t('closeMenu') : t('openMenu')}
        </button>
        <nav className={open ? 'nav open' : 'nav'} id="nav" aria-label={t('mainNav')}>
          {NAV.map(([href, key, k]) => (
            <a key={key} href={L(href)} aria-current={k && k === current ? 'page' : undefined}>{t(`nav.${key}`)}</a>
          ))}
          {account ? (
            <>
              <span className="acct" title={`${t('signedInAs')} ${account.email}`}>
                <b>{account.org}</b>
                <span className={account.verified ? 'vb ok' : 'vb wait'}>{account.verified ? t('verified') : t('pending')}</span>
              </span>
              <form action={signOut} style={{ display: 'contents' }}>
                <input type="hidden" name="locale" value={locale} />
                <button className="so" type="submit" id="signout">{t('signOut')}</button>
              </form>
            </>
          ) : (
            <a className="pill f sm signin" href={L('/login')}>{t('signIn')}</a>
          )}
          <a className="lang" href={`/${other}${pathname === '/' ? '' : pathname}`} lang={other} hrefLang={other} aria-label={t('switchLang')}>
            {t('otherLangShort')}
          </a>
        </nav>
      </div>
    </header>
  );
}
