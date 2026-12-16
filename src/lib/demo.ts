import 'server-only';

export type DemoRole = 'oil_company' | 'lab' | 'builder';
export type DemoAccount = { role: DemoRole; email: string; password: string };

// The shared demo logins from supabase/seed.sql. They hold sample data only.
const DEFAULT_DEMO_ACCOUNTS =
  'oil_company:ops@petro-demo.dz:clay-demo-2026,lab:lab@labo-demo.dz:clay-demo-2026,builder:builder@batir-demo.dz:clay-demo-2026';
const ROLES: readonly string[] = ['oil_company', 'lab', 'builder'];

/** Demo logins for the panel on /login. Empty unless NEXT_PUBLIC_DEMO_MODE is "true".
 *  DEMO_ACCOUNTS (optional) overrides them: comma-separated role:email:password. */
export function demoAccounts(): DemoAccount[] {
  if (process.env.NEXT_PUBLIC_DEMO_MODE !== 'true') return [];
  return (process.env.DEMO_ACCOUNTS || DEFAULT_DEMO_ACCOUNTS)
    .split(',')
    .map((x) => x.trim().split(':'))
    .filter((p) => p.length === 3 && ROLES.includes(p[0]) && p[1] && p[2])
    .map(([role, email, password]) => ({ role: role as DemoRole, email, password }));
}
