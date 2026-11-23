'use server';

import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { sendMail } from '@/lib/email';
import { allow } from '@/lib/ratelimit';
import { emailSchema } from '@/lib/validation';
import { requireActor, dbError, type ActionResult } from './common';

const quoteSchema = z.object({
  delivery: z.string().trim().min(2).max(300),
  email: emailSchema,
  items: z.array(z.object({ productId: z.uuid(), qty: z.number().int().min(1).max(100000) })).min(1).max(50),
});

/** "Request quote": verified builders only (checked here AND in create_quote() + RLS). Makers get an email. */
export async function requestQuote(input: unknown): Promise<ActionResult<{ id: string }>> {
  const actor = await requireActor(['builder'], { verified: true });
  if (!actor.ok) return actor;
  if (!allow(`quote:${actor.account.userId}`, 10, 3_600_000)) return { ok: false, error: 'invalid' };
  const p = quoteSchema.safeParse(input);
  if (!p.success) return { ok: false, error: 'invalid' };
  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc('create_quote', {
      p_delivery: p.data.delivery,
      p_email: p.data.email,
      p_items: p.data.items.map((i) => ({ product_id: i.productId, qty: i.qty })),
    })
    .single<{ quote_id: string; maker_emails: string[] }>();
  if (error || !data) return { ok: false, error: dbError('requestQuote', error) };
  await sendMail({
    to: data.maker_emails,
    subject: 'C.L.A.Y.: new quote request',
    text: `${actor.account.org} asked for prices on C.L.A.Y. (${p.data.items.length} product(s), delivery: ${p.data.delivery}). Reply to ${p.data.email}.`,
  });
  return { ok: true, data: { id: data.quote_id } };
}
