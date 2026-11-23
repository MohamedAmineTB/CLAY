'use server';

import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { allow, clientIp } from '@/lib/ratelimit';
import { DOC_KINDS, MAX_UPLOAD_BYTES, UPLOAD_TYPES } from '@/lib/domain';
import { signupSchema, optionalNif, optionalNis, optionalRc, optionalAlgerac, optionalPhone } from '@/lib/validation';
import { routing } from '@/i18n/routing';
import { requireActor, dbError, decimal, type ActionResult } from './common';

export type SignUpError = 'invalid' | 'free_email' | 'exists' | 'nif_taken' | 'rate' | 'confirm' | 'server';

/**
 * Sign-up in one pass: only email, password, account type and company name are required.
 * The company row is created by the database (trigger on confirmed users) as "pending" =
 * "Not verified". Role and verification can never come from the client after that.
 */
export async function signUp(input: unknown): Promise<{ ok: true; signedIn: boolean } | { ok: false; error: SignUpError }> {
  const ip = await clientIp();
  if (!allow(`signup:${ip}`, 5, 600_000)) return { ok: false, error: 'rate' };
  const raw = (input ?? {}) as Record<string, unknown>;
  const locale = routing.locales.includes(raw.locale as 'en') ? String(raw.locale) : 'en';
  const parsed = signupSchema.safeParse(raw);
  if (!parsed.success) {
    const free = parsed.error.issues.some((i) => i.message === 'free_provider');
    return { ok: false, error: free ? 'free_email' : 'invalid' };
  }
  const v = parsed.data;
  const supabase = await createClient();
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';
  const { data, error } = await supabase.auth.signUp({
    email: v.email,
    password: v.password,
    options: {
      emailRedirectTo: `${site}/api/auth/callback?next=/${locale}/start`,
      // Form data only: the database turns it into a "pending" company. No permissions are read from metadata.
      data: { role: v.role, legal_name: v.legal_name, rc_number: v.rc_number, nif: v.nif, nis: v.nis, algerac_number: v.algerac_number, phone: v.phone },
    },
  });
  if (error) {
    if (error.status === 429) return { ok: false, error: 'rate' };
    if (error.code === 'user_already_exists' || error.code === 'email_exists') return { ok: false, error: 'exists' };
    if (error.code === 'weak_password') return { ok: false, error: 'invalid' };
    console.error('[signUp]', error.status, error.code);
    return { ok: false, error: 'server' };
  }
  // With "Confirm email" off (local/dev), Supabase returns a session right away.
  // An existing confirmed email returns a user with no identities: treat as "exists".
  if (data.user && data.user.identities && data.user.identities.length === 0) return { ok: false, error: 'exists' };
  return { ok: true, signedIn: !!data.session };
}

/**
 * Upload one verification document to the private bucket.
 * Server-side checks: signed in, own company folder, kind, type (PDF/JPG/PNG by magic bytes) and size (5 MB).
 * The file name is random; the user's file name and path are never used.
 */
export async function uploadDocument(form: FormData): Promise<ActionResult<{ kind: string }>> {
  const actor = await requireActor(['oil_company', 'lab', 'builder']);
  if (!actor.ok) return actor;
  if (!allow(`upload:${actor.account.userId}`, 30, 3_600_000)) return { ok: false, error: 'invalid' };
  const kind = z.enum(DOC_KINDS).safeParse(form.get('kind'));
  const file = form.get('file');
  if (!kind.success || !(file instanceof File) || file.size === 0 || file.size > MAX_UPLOAD_BYTES) return { ok: false, error: 'invalid' };
  const ext = UPLOAD_TYPES[file.type];
  if (!ext) return { ok: false, error: 'invalid' };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const magic = { pdf: [0x25, 0x50, 0x44, 0x46], png: [0x89, 0x50, 0x4e, 0x47], jpg: [0xff, 0xd8, 0xff] }[ext]!;
  if (!magic.every((b, i) => bytes[i] === b)) return { ok: false, error: 'invalid' };

  const supabase = await createClient();
  const path = `${actor.account.companyId}/${kind.data}/${randomUUID()}.${ext}`;
  const up = await supabase.storage.from('verification-docs').upload(path, bytes, { contentType: file.type, upsert: false });
  if (up.error) { console.error('[upload]', up.error.message.slice(0, 120)); return { ok: false, error: 'server' }; }
  const { error } = await supabase.from('verification_documents').insert({ company_id: actor.account.companyId, kind: kind.data, storage_path: path });
  if (error) return { ok: false, error: dbError('uploadDocument', error) };
  revalidatePath('/[locale]/account', 'page');
  return { ok: true, data: { kind: kind.data } };
}

const detailsSchema = z.object({ rc_number: optionalRc, nif: optionalNif, nis: optionalNis, algerac_number: optionalAlgerac, phone: optionalPhone });

/** Owner fills in optional identity details (allowed only while not verified: DB guard + this check). */
export async function saveDetails(input: unknown): Promise<ActionResult> {
  const actor = await requireActor(['oil_company', 'lab', 'builder']);
  if (!actor.ok) return actor;
  if (actor.account.status === 'verified') return { ok: false, error: 'conflict' };
  const p = detailsSchema.safeParse(input);
  if (!p.success) return { ok: false, error: 'invalid' };
  const supabase = await createClient();
  const { error } = await supabase.from('companies').update(p.data).eq('id', actor.account.companyId);
  if (error) return { ok: false, error: error.code === '23505' ? 'conflict' : dbError('saveDetails', error) };
  revalidatePath('/[locale]/account', 'page');
  return { ok: true, data: undefined };
}

const siteSchema = z.object({
  name: z.string().trim().min(1).max(200),
  lat: z.union([z.literal(''), z.preprocess(decimal, z.number().min(-90).max(90))]).optional(),
  lng: z.union([z.literal(''), z.preprocess(decimal, z.number().min(-180).max(180))]).optional(),
}).refine((v) => (v.lat === '' || v.lat == null) === (v.lng === '' || v.lng == null));

/** Add or update a site (by name) with an optional position. */
export async function saveSite(input: unknown): Promise<ActionResult> {
  const actor = await requireActor(['oil_company', 'lab', 'builder']);
  if (!actor.ok) return actor;
  const p = siteSchema.safeParse(input);
  if (!p.success) return { ok: false, error: 'invalid' };
  const lat = p.data.lat === '' || p.data.lat == null ? null : p.data.lat;
  const lng = p.data.lng === '' || p.data.lng == null ? null : p.data.lng;
  const supabase = await createClient();
  const { data: existing } = await supabase.from('sites').select('id').eq('company_id', actor.account.companyId).ilike('name', p.data.name.replace(/[\\%_]/g, '\\$&')).maybeSingle();
  const { error } = existing
    ? await supabase.from('sites').update({ lat, lng }).eq('id', existing.id)
    : await supabase.from('sites').insert({ company_id: actor.account.companyId, name: p.data.name, lat, lng });
  if (error) return { ok: false, error: dbError('saveSite', error) };
  revalidatePath('/[locale]/account', 'page');
  return { ok: true, data: undefined };
}
