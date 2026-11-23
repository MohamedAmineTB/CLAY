import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { renderToBuffer } from '@react-pdf/renderer';
import { createClient } from '@/lib/supabase/server';
import { CertificatePdf, type CertData } from '@/lib/pdf/CertificatePdf';
import en from '../../../../../messages/en.json';
import fr from '../../../../../messages/fr.json';

export const runtime = 'nodejs';

/**
 * GET /api/certificates/:batchId: lab certificate as a PDF, rendered on the server.
 * Only for signed-in users allowed to see the full batch (owner, assigned lab, admin):
 * batch_detail() applies those rules in the database, so changing the id gives nothing.
 */
export async function GET(req: NextRequest, ctx: RouteContext<'/api/certificates/[batchId]'>) {
  const { batchId } = await ctx.params;
  if (!z.uuid().safeParse(batchId).success) return new NextResponse('Not found', { status: 404 });
  const locale = req.nextUrl.searchParams.get('locale') === 'fr' ? 'fr' : 'en';

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return new NextResponse('Sign in required', { status: 401 });

  const { data, error } = await supabase.rpc('batch_detail', { p_batch: batchId });
  const b = data as CertData | null;
  if (error || !b || !b.certificate || b.limited) return new NextResponse('Not found', { status: 404 });

  const pdf = await renderToBuffer(CertificatePdf({ b, m: locale === 'fr' ? fr : en, locale }));
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${b.certificate.cert_number}.pdf"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
