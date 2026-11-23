'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { CATEGORIES, METALS, SAFE_USES, TEXTURES, TREATMENTS } from '@/lib/domain';
import { requireActor, dbError, decimal, type ActionResult } from './common';

const uuid = z.uuid();

/** Accept or decline a test request (verified labs only; re-checked in decide_lab_request()). */
export async function decideRequest(input: unknown): Promise<ActionResult<{ code: string }>> {
  const actor = await requireActor(['lab'], { verified: true });
  if (!actor.ok) return actor;
  const p = z.object({ requestId: uuid, accept: z.boolean() }).safeParse(input);
  if (!p.success) return { ok: false, error: 'invalid' };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('decide_lab_request', { p_request: p.data.requestId, p_accept: p.data.accept });
  if (error) return { ok: false, error: dbError('decideRequest', error) };
  revalidatePath('/[locale]/lab', 'page');
  return { ok: true, data: { code: String(data) } };
}

/** "Request batch" / "Cancel request" on Find waste. */
export async function toggleBatchRequest(input: unknown): Promise<ActionResult<{ code: string; requested: boolean }>> {
  const actor = await requireActor(['lab'], { verified: true });
  if (!actor.ok) return actor;
  const p = z.object({ batchId: uuid, request: z.boolean() }).safeParse(input);
  if (!p.success) return { ok: false, error: 'invalid' };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc(p.data.request ? 'request_batch' : 'cancel_batch_request', { p_batch: p.data.batchId });
  if (error) return { ok: false, error: dbError('toggleBatchRequest', error) };
  revalidatePath('/[locale]/lab', 'layout');
  return { ok: true, data: { code: String(data), requested: p.data.request } };
}

const certSchema = z.object({
  batchId: uuid,
  oil_before: z.preprocess(decimal, z.number().gt(0).max(100)),
  oil_after: z.preprocess(decimal, z.number().gt(0).max(100)),
  metals: z.enum(METALS),
  treatment: z.enum(TREATMENTS),
  use: z.enum(SAFE_USES),
});

/** "Sign and issue": verified, ALGERAC-accredited, assigned lab only (re-checked in issue_certificate() + RLS). */
export async function issueCertificate(input: unknown): Promise<ActionResult<{ cert: string; disposal: boolean }>> {
  const actor = await requireActor(['lab'], { verified: true });
  if (!actor.ok) return actor;
  const p = certSchema.safeParse(input);
  if (!p.success) return { ok: false, error: 'invalid' };
  const v = p.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc('issue_certificate', { p_batch: v.batchId, p_oil_before: v.oil_before, p_oil_after: v.oil_after, p_metals: v.metals, p_treatment: v.treatment, p_use: v.use })
    .single<{ cert_number: string; disposal: boolean }>();
  if (error || !data) return { ok: false, error: dbError('issueCertificate', error) };
  revalidatePath('/[locale]/lab', 'layout');
  return { ok: true, data: { cert: data.cert_number, disposal: data.disposal } };
}

/** Assigned lab records the next tracking step. */
export async function advanceBatch(input: unknown): Promise<ActionResult<{ status: string }>> {
  const actor = await requireActor(['lab'], { verified: true });
  if (!actor.ok) return actor;
  const p = z.object({ batchId: uuid, truckLoads: z.coerce.number().int().min(0).max(999).optional() }).safeParse(input);
  if (!p.success) return { ok: false, error: 'invalid' };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('advance_batch', { p_batch: p.data.batchId, p_truck_loads: p.data.truckLoads ?? null });
  if (error) return { ok: false, error: dbError('advanceBatch', error) };
  revalidatePath('/[locale]/company/batches/[id]', 'page');
  return { ok: true, data: { status: String(data) } };
}

const productSchema = z.object({
  category: z.enum(CATEGORIES),
  name_en: z.string().trim().min(2).max(120),
  name_fr: z.string().trim().min(2).max(120),
  spec_en: z.string().trim().max(200).optional().default(''),
  spec_fr: z.string().trim().max(200).optional().default(''),
  unit: z.string().trim().min(1).max(60),
  price_dzd: z.union([z.literal(''), z.preprocess(decimal, z.number().min(0).max(1e10))]).optional(),
  waste_t_per_unit: z.preprocess(decimal, z.number().min(0).max(100000)),
  texture: z.enum(TEXTURES),
  source_batch_id: z.union([z.literal(''), uuid]).optional(),
});

/** Verified labs/recyclers add products to the shop (RLS: products_insert_maker). */
export async function addProduct(input: unknown): Promise<ActionResult<{ name: string }>> {
  const actor = await requireActor(['lab'], { verified: true });
  if (!actor.ok) return actor;
  const p = productSchema.safeParse(input);
  if (!p.success) return { ok: false, error: 'invalid' };
  const v = p.data;
  const supabase = await createClient();
  if (v.source_batch_id) {
    // Only a batch this lab certified for reuse can be named as the source.
    const { data: b } = await supabase.from('batches').select('id').eq('id', v.source_batch_id).eq('assigned_lab_id', actor.account.companyId).maybeSingle();
    if (!b) return { ok: false, error: 'invalid' };
  }
  const { error } = await supabase.from('products').insert({
    maker_company_id: actor.account.companyId, category: v.category, name_en: v.name_en, name_fr: v.name_fr,
    spec_en: v.spec_en, spec_fr: v.spec_fr, unit: v.unit, price_dzd: v.price_dzd === '' || v.price_dzd == null ? null : v.price_dzd,
    waste_t_per_unit: v.waste_t_per_unit, texture: v.texture, source_batch_id: v.source_batch_id || null,
  });
  if (error) return { ok: false, error: dbError('addProduct', error) };
  revalidatePath('/[locale]/lab/products', 'page');
  revalidatePath('/[locale]/shop', 'page');
  return { ok: true, data: { name: v.name_en } };
}
