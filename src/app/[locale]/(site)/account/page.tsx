import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { getAccount } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { failIf } from '@/lib/must';
import { signOut } from '@/lib/actions/auth';
import { ROLE_HOME } from '@/lib/guards';
import { DOCS_FOR } from '@/lib/domain';
import { PasswordForm } from '@/components/forms/PasswordForm';
import { DetailsForm, DocsUpload, SitesForm, type Details, type DocRow, type SiteRow } from './AccountClient';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('account');
  return { title: `${t('title')} — C.L.A.Y.` };
}

export default async function AccountPage({ params }: PageProps<'/[locale]/account'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const account = await getAccount();
  if (!account) redirect(`/${locale}/login?next=/${locale}/account`);
  const t = await getTranslations('account');
  const t2 = await getTranslations('account2');
  const tc = await getTranslations('common');

  const supabase = await createClient();
  const [{ data: me, error: e1 }, { data: docs, error: e2 }, { data: sites, error: e3 }] = await Promise.all([
    supabase.rpc('my_account').maybeSingle<Details & { rejection_reason: string | null }>(),
    supabase.from('verification_documents').select('id, kind, status, reviewer_note, created_at').eq('company_id', account.companyId).order('created_at', { ascending: false }),
    supabase.from('sites').select('id, name, lat, lng').eq('company_id', account.companyId).order('created_at'),
  ]);
  failIf('account', e1, e2, e3);
  const verified = account.status === 'verified';

  return (
    <main className="wrap">
      <div className="phead">
        <div>
          <p className="over">{t('over')}</p>
          <h1 className="h1"><span className="ln" data-reveal="glitch">{t('title')}</span></h1>
        </div>
        <div className="pside">
          <div className="acts">
            <span className={verified ? 'vb ok' : 'vb wait'}>{verified ? tc('verified') : t2('notVerified')}</span>
            {account.isAdmin ? <a className="pill k sm" href={`/${locale}/admin`}>{t2('admin')}</a> : null}
          </div>
          {me?.rejection_reason ? <p className="pend" role="status">{me.rejection_reason}</p> : null}
        </div>
      </div>

      <div className="split">
        <div className="main" style={{ display: 'grid', gap: 28 }}>
          <section className="panel" aria-labelledby="dh">
            <h2 className="h2" id="dh" style={{ fontSize: 26 }}>{t2('detailsH')}</h2>
            <p className="hint" style={{ margin: '6px 0 18px' }}>{t2('detailsP')}</p>
            <DetailsForm role={account.role} locked={verified} initial={{
              rc_number: me?.rc_number ?? '', nif: me?.nif ?? '', nis: me?.nis ?? '', algerac_number: me?.algerac_number ?? '', phone: me?.phone ?? '',
            }} />
          </section>

          <section className="panel" aria-labelledby="doch">
            <h2 className="h2" id="doch" style={{ fontSize: 26 }}>{t2('docsH')}</h2>
            <p className="hint" style={{ margin: '6px 0 18px' }}>{t2('docsP')}</p>
            <DocsUpload kinds={DOCS_FOR[account.role]} docs={(docs ?? []) as DocRow[]} />
          </section>

          {account.role !== 'builder' ? (
            <section className="panel" aria-labelledby="sih">
              <h2 className="h2" id="sih" style={{ fontSize: 26 }}>{t2('sitesH')}</h2>
              <p className="hint" style={{ margin: '6px 0 18px' }}>{t2('sitesP')}</p>
              <SitesForm sites={(sites ?? []) as SiteRow[]} />
            </section>
          ) : null}
        </div>

        <aside className="side" style={{ display: 'grid', gap: 28, alignContent: 'start' }}>
          <section className="panel">
            <dl className="form" style={{ gap: 14 }}>
              <div><dt className="hint">{t('company')}</dt><dd><b>{account.org}</b></dd></div>
              <div><dt className="hint">{t('role')}</dt><dd>{t(`roles.${account.role}`)}</dd></div>
              <div><dt className="hint">{t('email')}</dt><dd className="id">{account.email}</dd></div>
            </dl>
            <div className="acts" style={{ marginTop: 20 }}>
              <a className="pill f" href={`/${locale}${ROLE_HOME[account.role]}`}>{t('goArea')}</a>
              <form action={signOut}>
                <input type="hidden" name="locale" value={locale} />
                <button className="pill k" type="submit">{t('signOut')}</button>
              </form>
            </div>
          </section>
          <section className="panel" aria-labelledby="pwh">
            <h2 className="h2" id="pwh" style={{ fontSize: 26, marginBottom: 14 }}>{t2('pwH')}</h2>
            <PasswordForm submitLabel={t2('pwSave')} savedMsg={t2('pwSaved')} />
          </section>
        </aside>
      </div>
    </main>
  );
}
