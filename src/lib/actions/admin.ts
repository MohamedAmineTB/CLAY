'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { sendMail } from '@/lib/email';
import { requireActor, dbError, type ActionResult } from './common';

/** Approve / reject a company. Admin only (checked here AND in admin_set_company_status(), which writes audit_log). */
export async function setCompanyStatus(input: unknown): Promise<ActionResult> {
  const actor = await requireActor('admin');
  if (!actor.ok) return actor;
  const p = z.object({
    companyId: z.uuid(),
    status: z.enum(['verified', 'rejected', 'suspended', 'pending']),
    reason: z.string().trim().max(500).optional(),
    locale: z.enum(['en', 'fr']).default('en'),
  }).safeParse(input);
  if (!p.success || (p.data.status === 'rejected' && !p.data.reason)) return { ok: false, error: 'invalid' };
  const supabase = await createClient();
  const { data: emails, error } = await supabase.rpc('admin_set_company_status', { p_company: p.data.companyId, p_status: p.data.status, p_reason: p.data.reason ?? null });
  if (error) return { ok: false, error: dbError('setCompanyStatus', error) };
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';
  if (p.data.status === 'verified') {
    await sendMail({ to: (emails as string[]) ?? [], subject: 'C.L.A.Y.: your company is verified', text: `Your company account on C.L.A.Y. is verified. Every action is now unlocked: ${site}/${p.data.locale}/start` });
  } else if (p.data.status === 'rejected') {
    await sendMail({ to: (emails as string[]) ?? [], subject: 'C.L.A.Y.: we could not verify your company', text: `Reason: ${p.data.reason}\nYou can fix it from your account: ${site}/${p.data.locale}/account` });
  }
  revalidatePath('/[locale]/admin', 'layout');
  return { ok: true, data: undefined };
}

export async function setCalled(input: unknown): Promise<ActionResult> {
  const actor = await requireActor('admin');
  if (!actor.ok) return actor;
  const p = z.object({ companyId: z.uuid(), called: z.boolean() }).safeParse(input);
  if (!p.success) return { ok: false, error: 'invalid' };
  const supabase = await createClient();
  const { error } = await supabase.rpc('admin_set_called', { p_company: p.data.companyId, p_called: p.data.called });
  if (error) return { ok: false, error: dbError('setCalled', error) };
  revalidatePath('/[locale]/admin', 'layout');
  return { ok: true, data: undefined };
}

export async function setDocumentStatus(input: unknown): Promise<ActionResult> {
  const actor = await requireActor('admin');
  if (!actor.ok) return actor;
  const p = z.object({ docId: z.uuid(), status: z.enum(['approved', 'rejected', 'pending']), note: z.string().trim().max(500).optional() }).safeParse(input);
  if (!p.success) return { ok: false, error: 'invalid' };
  const supabase = await createClient();
  const { error } = await supabase.rpc('admin_set_document_status', { p_doc: p.data.docId, p_status: p.data.status, p_note: p.data.note ?? null });
  if (error) return { ok: false, error: dbError('setDocumentStatus', error) };
  revalidatePath('/[locale]/admin', 'layout');
  return { ok: true, data: undefined };
}

/** Short-lived (2 min) signed URL for one verification document. Admin only; storage RLS also checks. */
export async function documentUrl(input: unknown): Promise<ActionResult<{ url: string }>> {
  const actor = await requireActor('admin');
  if (!actor.ok) return actor;
  const p = z.object({ docId: z.uuid() }).safeParse(input);
  if (!p.success) return { ok: false, error: 'invalid' };
  const supabase = await createClient();
  const { data: doc } = await supabase.from('verification_documents').select('storage_path').eq('id', p.data.docId).maybeSingle();
  if (!doc) return { ok: false, error: 'invalid' };
  const { data, error } = await supabase.storage.from('verification-docs').createSignedUrl(doc.storage_path, 120);
  if (error || !data) return { ok: false, error: 'server' };
  return { ok: true, data: { url: data.signedUrl } };
}
