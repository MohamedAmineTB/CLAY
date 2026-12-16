import { Document, Page, Text, View, StyleSheet } from '@react-pdf/renderer';
import type en from '../../../messages/en.json';

export type CertData = {
  public_code: string; waste_type: string; quantity_t: number; limited?: boolean;
  site: { name: string } | null; lab: { name: string } | null; company: string;
  certificate: { cert_number: string; oil_before_pct: number; oil_after_pct: number; heavy_metals: string; treatment: string; safe_use: string; signed_at: string; signed_by: string | null } | null;
};
type Msgs = typeof en;

const G = '#0E6B57', INK = '#111111', MUTED = '#666b74', HAIR = '#dcdee2';
const s = StyleSheet.create({
  page: { padding: 40, fontFamily: 'Helvetica', fontSize: 11, color: INK },
  stripe: { flexDirection: 'row', height: 4, marginBottom: 18 },
  brand: { fontSize: 20, fontFamily: 'Helvetica-Bold' },
  muted: { color: MUTED },
  box: { borderWidth: 1.5, borderColor: INK, borderRadius: 10, marginTop: 18 },
  hd: { flexDirection: 'row', justifyContent: 'space-between', padding: 12, borderBottomWidth: 1, borderColor: HAIR, backgroundColor: '#fafbfa' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: '50%', padding: 12, borderBottomWidth: 1, borderRightWidth: 1, borderColor: HAIR },
  k: { color: MUTED, fontSize: 10 },
  v: { fontSize: 18, fontFamily: 'Helvetica-Bold', marginTop: 4 },
  verdict: { padding: 14, fontSize: 13, fontFamily: 'Helvetica-Bold' },
});

/** Lab certificate PDF, laid out like the certificate card on batch.html. Contains only data we generate. */
export function CertificatePdf({ b, m, locale }: { b: CertData; m: Msgs; locale: string }) {
  const c = b.certificate!;
  const L = m.labels as unknown as Record<string, Record<string, string>>;
  const safe = c.safe_use !== 'none';
  const date = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(c.signed_at));
  return (
    <Document title={`${c.cert_number} · ${b.public_code}`} author="C.L.A.Y." producer="C.L.A.Y.">
      <Page size="A4" style={s.page}>
        <View style={s.stripe}>{[G, '#c97a2b', '#1f6f78', '#b5653f'].map((col) => <View key={col} style={{ flex: 1, backgroundColor: col }} />)}</View>
        <Text style={s.brand}>C.L.A.Y.</Text>
        <Text style={s.muted}>{m.common.tagline}</Text>
        <Text style={{ fontSize: 22, fontFamily: 'Helvetica-Bold', marginTop: 22 }}>{m.batch.certH} · {b.public_code}</Text>
        <Text style={[s.muted, { marginTop: 4 }]}>{L.waste[b.waste_type]} · {Number(b.quantity_t)} t{b.site?.name ? ` · ${b.site.name}` : ''} · {b.company}</Text>
        <View style={s.box}>
          <View style={s.hd}><Text>{m.batch.certificate} {c.cert_number}</Text><Text style={s.muted}>{date} · {b.lab?.name ?? ''}</Text></View>
          <View style={s.grid}>
            <View style={s.cell}><Text style={s.k}>{m.batch.oilBefore}</Text><Text style={s.v}>{Number(c.oil_before_pct)} %</Text></View>
            <View style={s.cell}><Text style={s.k}>{m.batch.oilAfter}</Text><Text style={[s.v, { color: G }]}>{Number(c.oil_after_pct)} %</Text><Text style={[s.k, { marginTop: 4 }]}>{m.batch.limit.replace(/<[^>]+>/g, '')}</Text></View>
            <View style={s.cell}><Text style={s.k}>{m.batch.metals}</Text><Text style={s.v}>{L.metals[c.heavy_metals]}</Text></View>
            <View style={s.cell}><Text style={s.k}>{m.batch.treatment}</Text><Text style={s.v}>{L.treatment[c.treatment]}</Text></View>
          </View>
          <Text style={[s.verdict, { color: safe ? G : '#b3261e' }]}>
            {safe ? m.batch.safe.replace('{use}', L.use[c.safe_use].toLowerCase()) : m.batch.unsafe}
          </Text>
          {c.signed_by ? <Text style={[s.muted, { paddingHorizontal: 14, paddingBottom: 14 }]}>{m.batch.signedBy.replace('{name}', c.signed_by)}</Text> : null}
        </View>
      </Page>
    </Document>
  );
}
