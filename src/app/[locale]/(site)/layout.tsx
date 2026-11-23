import { notFound } from 'next/navigation';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { setRequestLocale } from 'next-intl/server';
import { routing } from '@/i18n/routing';
import { fontVars } from '@/lib/fonts';
import { SiteHeader } from '@/components/site/SiteHeader';
import { SiteFooter } from '@/components/site/SiteFooter';
import { getAccount } from '@/lib/auth';
import { Motion } from '@/components/site/Motion';
import '@/styles/site.css';

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function SiteRootLayout({ children, params }: LayoutProps<'/[locale]'>) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const account = await getAccount();
  return (
    <html lang={locale} className={fontVars} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js-anim')" }} />
      </head>
      <body>
        <NextIntlClientProvider>
          <SiteHeader account={account ? { org: account.org, email: account.email, verified: account.status === 'verified' } : null} />
          {children}
          <SiteFooter />
          <Motion />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
