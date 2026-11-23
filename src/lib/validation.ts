import { z } from 'zod';
import { FREE_EMAIL } from './domain';

/** Passwords: at least 8 characters, with at least one letter and one digit. */
export const passwordSchema = z.string().min(8).max(128).regex(/[A-Za-z]/).regex(/[0-9]/);

export const emailSchema = z.string().trim().toLowerCase().email().max(254);

/** Work email: a company domain, not a free provider (prototype rule). */
export const workEmailSchema = emailSchema.refine((v) => !FREE_EMAIL.test(v), { message: 'free_provider' });

/** Strips spaces, dots and dashes people type in identifiers. */
export const digitsOnly = (v: string) => v.replace(/[\s.\-]/g, '');

const optional = (s: z.ZodType<string>) => z.union([z.literal(''), s]).optional().transform((v) => v || null);

/** NIF: 15 digits, or 20 for a branch (spaces/dots/dashes allowed in input). */
export const nifSchema = z.string().transform(digitsOnly).pipe(z.string().regex(/^\d{15}(\d{5})?$/));
/** NIS: 15 digits. */
export const nisSchema = z.string().transform(digitsOnly).pipe(z.string().regex(/^\d{15}$/));
/** RC (CNRC) number: at least 6 characters once spaces are removed. */
export const rcSchema = z.string().trim().max(40).refine((v) => v.replace(/\s/g, '').length >= 6);
export const algeracSchema = z.string().trim().min(3).max(40);
export const phoneSchema = z.string().trim().max(40).regex(/^[+0-9 ()./-]{6,40}$/);

export const optionalNif = optional(nifSchema);
export const optionalNis = optional(nisSchema);
export const optionalRc = optional(rcSchema);
export const optionalAlgerac = optional(algeracSchema);
export const optionalPhone = optional(phoneSchema);

export const ROLES = ['oil_company', 'lab', 'builder'] as const;

/** Sign-up: only email, password, account type and company name are required. */
export const signupSchema = z.object({
  role: z.enum(ROLES),
  legal_name: z.string().trim().min(2).max(200),
  email: workEmailSchema,
  password: passwordSchema,
  rc_number: optionalRc,
  nif: optionalNif,
  nis: optionalNis,
  algerac_number: optionalAlgerac,
  phone: optionalPhone,
});

/** Amount in tons: "120", "12,5" or "12.5"; above 0, at most `max`. */
export const tonsSchema = (max: number) =>
  z.preprocess((v) => (typeof v === 'string' ? Number(v.trim().replace(',', '.')) : v), z.number().gt(0).max(max));

/** Same-site redirect target under a known locale (open-redirect guard). */
export function safeNextPath(next: unknown, fallback: string): string {
  if (typeof next === 'string' && /^\/(en|fr)(\/[A-Za-z0-9\-_/]*)?$/.test(next) && !next.includes('//')) return next;
  return fallback;
}
