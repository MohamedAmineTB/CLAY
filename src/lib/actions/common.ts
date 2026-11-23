import 'server-only';
import { getAccount, type Account, type Role } from '@/lib/auth';

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: ActionError };
export type ActionError = 'not_signed_in' | 'wrong_role' | 'not_verified' | 'invalid' | 'not_accredited' | 'conflict' | 'server';

/** Known codes raised by our SQL functions (private.require); anything else becomes "server". */
const SQL_CODES: Record<string, ActionError> = {
  not_signed_in: 'not_signed_in', wrong_role: 'wrong_role', not_verified: 'not_verified', not_accredited: 'not_accredited',
  bad_quantity: 'invalid', bad_site: 'invalid', bad_values: 'invalid', bad_delivery: 'invalid', bad_email: 'invalid',
  empty_quote: 'invalid', bad_qty: 'invalid', bad_product: 'invalid', request_closed: 'conflict', already_taken: 'conflict',
  batch_closed: 'conflict', already_certified: 'conflict', no_next_step: 'conflict', not_your_batch: 'wrong_role',
  not_admin: 'wrong_role', reason_required: 'invalid', not_found: 'invalid',
};

/** Map a database error to a safe code. Details are logged on the server only, never returned. */
export function dbError(where: string, err: { message?: string; code?: string } | null): ActionError {
  const code = SQL_CODES[err?.message ?? ''];
  if (code) return code;
  console.error(`[action:${where}]`, err?.code ?? '', (err?.message ?? '').slice(0, 200));
  return 'server';
}

/** Identity + role (+ verified) check for every Server Action. */
export async function requireActor(roles: Role[] | 'admin', opts: { verified?: boolean } = {}): Promise<{ ok: true; account: Account } | { ok: false; error: ActionError }> {
  const account = await getAccount();
  if (!account) return { ok: false, error: 'not_signed_in' };
  if (roles === 'admin' ? !account.isAdmin : !roles.includes(account.role)) return { ok: false, error: 'wrong_role' };
  if (opts.verified && account.status !== 'verified') return { ok: false, error: 'not_verified' };
  return { ok: true, account };
}

/** "12,5" and "12.5" both parse; anything else is NaN. */
export const decimal = (v: unknown) => (typeof v === 'string' ? Number(v.trim().replace(',', '.')) : typeof v === 'number' ? v : NaN);
