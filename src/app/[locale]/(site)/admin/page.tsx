import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { createClient } from '@/lib/supabase/server';
import { failIf } from '@/lib/must';
import { requireArea } from '@/lib/guards';
import { Chev } from '@/components/site/ui';

export const metadata: Metadata = { title: 'Company checks — C.L.A.Y.', robots: { index: false } };

type Row = { id: string; legal_name: string; role: 'oil_company' | 'lab' | 'builder'; status: string; created_at: string; docs: number; docs_pending: number };

export default async function AdminPage({ params, searchParams }: PageProps<'/[locale]/admin'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { panel } = await requireArea(locale, 'admin', `/${locale}/admin`);
  if (panel) return panel;
  const t = await getTranslations('adminP');
  const ta = await getTranslations('account');
  const tc = await getTranslations('common');
  const sp = await searchParams;
  const f = (['pending', 'verified', 'rejected', 'all'] as const).find((x) => x === sp.f) ?? 'pending';

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('admin_companies', { p_status: f === 'all' ? null : f });
  failIf('admin_companies', error);
  const rows = (data ?? []) as Row[];
  const fmt = (s: string) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(s));
  const label = { pending: t('fPending'), verified: t('fVerified'), rejected: t('fRejected'), all: t('fAll') };

  return (
    <main className="wrap">
      <section className="phead">
        <div>
          <p className="over">{t('over')}</p>
          <h1 className="h1"><span className="ln" data-reveal="glitch">{t('h1')}</span></h1>
        </div>
        <div className="pside"><p className="lede">{t('lede')}</p></div>
      </section>
      <div className="frame">
        <div className="fbar">
          <div className="chips" role="group" aria-label={t('filterAria')}>
            {(['pending', 'verified', 'rejected', 'all'] as const).map((k) => (
              <a key={k} className="chip" href={`/${locale}/admin?f=${k}`} aria-current={f === k ? 'page' : undefined} style={{ textDecoration: 'none', ...(f === k ? { background: 'var(--ink)', borderColor: 'var(--ink)', color: '#fff' } : {}) }}>{label[k]}</a>
            ))}
          </div>
        </div>
        <div className="tbl">
          <table>
            <thead><tr>{(t.raw('th') as string[]).map((h, i) => <th key={h} scope="col">{i === 5 ? <span className="sr">{h}</span> : h}</th>)}</tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td><b>{r.legal_name}</b></td>
                  <td>{ta(`roles.${r.role}`)}</td>
                  <td>{fmt(r.created_at)}</td>
                  <td>{r.docs}{r.docs_pending ? ` (${r.docs_pending} ${t('docStatus.pending').toLowerCase()})` : ''}</td>
                  <td><span className={r.status === 'verified' ? 'vb ok' : 'vb wait'}>{r.status === 'verified' ? tc('verified') : r.status === 'pending' ? t('fPending') : t('fRejected')}</span></td>
                  <td className="go"><a href={`/${locale}/admin/companies/${r.id}`}>{t('open')} <Chev /></a></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length === 0 ? <div className="empty"><b>{t('emptyB')}</b>{t('emptyT')}</div> : null}
      </div>
    </main>
  );
}
