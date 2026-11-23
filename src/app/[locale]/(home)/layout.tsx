import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { routing } from '@/i18n/routing';
import { fontVars } from '@/lib/fonts';
import '@/styles/home.css';

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: LayoutProps<'/[locale]'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'meta' });
  return { title: t('homeTitle'), description: t('homeDescription') };
}

/* The home page has its own root layout: its CSS (ported verbatim from index.html)
   reuses class names such as .logo, .pill and .foot that mean something else in app.css. */
export default async function HomeRootLayout({ children, params }: LayoutProps<'/[locale]'>) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  return (
    <html lang={locale} className={fontVars} suppressHydrationWarning>
      <head>
        {/* Same as the prototype: hide reveal targets only when JS runs. */}
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js-anim')" }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
