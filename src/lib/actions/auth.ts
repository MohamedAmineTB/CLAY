'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { routing } from '@/i18n/routing';
import { allow, clientIp } from '@/lib/ratelimit';
import { passwordSchema, safeNextPath } from '@/lib/validation';

export type SignInState = { error: 'invalid' | 'rate' | 'missing' | null };
export type SimpleState = { ok: boolean; error: 'invalid' | 'rate' | 'weak' | 'expired' | 'server' | null };

const credentials = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(128),
});

const locales: readonly string[] = routing.locales;
const safeLocale = (l: unknown) => (typeof l === 'string' && locales.includes(l) ? l : routing.defaultLocale);

export async function signIn(_prev: SignInState, form: FormData): Promise<SignInState> {
  const locale = safeLocale(form.get('locale'));
  const parsed = credentials.safeParse({ email: form.get('email'), password: form.get('password') });
  if (!parsed.success) return { error: 'missing' };
  const ip = await clientIp();
  // 10 attempts per 10 minutes per email+IP, and 30 per IP.
  if (!allow(`login:${ip}:${parsed.data.email}`, 10, 600_000) || !allow(`login:${ip}`, 30, 600_000)) return { error: 'rate' };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: error.status === 429 ? 'rate' : 'invalid' }; // never says whether the email exists
  redirect(safeNextPath(form.get('next'), `/${locale}/start`));
}

export async function signOut(form: FormData) {
  const locale = safeLocale(form.get('locale'));
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect(`/${locale}`);
}

/** Sends a reset link. Always answers the same way, whether or not the email has an account. */
export async function requestPasswordReset(_prev: SimpleState, form: FormData): Promise<SimpleState> {
  const locale = safeLocale(form.get('locale'));
  const email = z.string().trim().toLowerCase().email().max(254).safeParse(form.get('email'));
  if (!email.success) return { ok: false, error: 'invalid' };
  const ip = await clientIp();
  if (!allow(`reset:${ip}`, 5, 600_000) || !allow(`reset:${email.data}`, 3, 600_000)) return { ok: false, error: 'rate' };
  const supabase = await createClient();
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';
  const { error } = await supabase.auth.resetPasswordForEmail(email.data, {
    redirectTo: `${site}/api/auth/callback?next=/${locale}/reset-password`,
  });
  if (error && error.status !== 429) console.error('[reset]', error.status);
  return { ok: true, error: null };
}

/** Sets a new password for the signed-in user (after a reset link, or from the account page). */
export async function updatePassword(_prev: SimpleState, form: FormData): Promise<SimpleState> {
  const pw = passwordSchema.safeParse(form.get('password'));
  if (!pw.success) return { ok: false, error: 'weak' };
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { ok: false, error: 'expired' };
  const { error } = await supabase.auth.updateUser({ password: pw.data });
  if (error) { console.error('[updatePassword]', error.status); return { ok: false, error: error.status === 422 ? 'weak' : 'server' }; }
  return { ok: true, error: null };
}
