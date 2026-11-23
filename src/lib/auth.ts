import 'server-only';
import { cache } from 'react';
import { createClient } from '@/lib/supabase/server';

export type Role = 'oil_company' | 'lab' | 'builder';
export type Account = {
  userId: string;
  email: string;
  companyId: string;
  org: string;
  role: Role;
  status: 'pending' | 'verified' | 'rejected' | 'suspended';
  isAdmin: boolean;
  fullName: string;
};

/** The verified signed-in user and their company, or null. Cached per request. */
export const getAccount = cache(async (): Promise<Account | null> => {
  const supabase = await createClient();
  const { data: userData, error } = await supabase.auth.getUser();
  if (error || !userData.user) return null;
  const { data } = await supabase.rpc('my_account').maybeSingle<{
    company_id: string; legal_name: string; role: Role; status: Account['status']; is_admin: boolean; full_name: string;
  }>();
  if (!data) return null;
  return {
    userId: userData.user.id,
    email: userData.user.email ?? '',
    companyId: data.company_id,
    org: data.legal_name,
    role: data.role,
    status: data.status,
    isAdmin: data.is_admin,
    fullName: data.full_name,
  };
});

/** Where each role lands after signing in (prototype: OL.HOME). */
export const HOME: Record<Role, string> = { oil_company: '/company', lab: '/lab', builder: '/shop' };
