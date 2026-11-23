'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { WASTE_TYPES } from '@/lib/domain';
import { requireActor, dbError, decimal, type ActionResult } from './common';

const listWasteSchema = z.object({
  waste_type: z.enum(WASTE_TYPES),
  quantity: z.preprocess(decimal, z.number().gt(0).max(5000)),
  site: z.string().trim().min(1).max(200),
  ready_from: z.union([z.literal(''), z.iso.date()]).optional(),
  notes: z.string().trim().max(1000).optional(),
});

/** Oil company lists a batch: verified oil companies only (checked here AND in list_waste() + RLS). */
export async function listWaste(input: unknown): Promise<ActionResult<{ code: string }>> {
  const actor = await requireActor(['oil_company'], { verified: true });
  if (!actor.ok) return actor;
  const parsed = listWasteSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'invalid' };
  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc('list_waste', {
      p_waste_type: v.waste_type,
      p_quantity: v.quantity,
      p_site_name: v.site,
      p_ready_from: v.ready_from || null,
      p_notes: v.notes || null,
    })
    .single<{ id: string; public_code: string; labs_asked: number }>();
  if (error || !data) return { ok: false, error: dbError('listWaste', error) };
  revalidatePath('/[locale]/company', 'page');
  return { ok: true, data: { code: data.public_code } };
}
