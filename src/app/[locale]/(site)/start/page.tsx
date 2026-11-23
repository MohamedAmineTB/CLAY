import { redirect } from 'next/navigation';
import { getAccount } from '@/lib/auth';
import { ROLE_HOME } from '@/lib/guards';

/** Sends a signed-in user to their own area (prototype: OL.HOME), or to sign-in. */
export default async function Start({ params }: PageProps<'/[locale]/start'>) {
  const { locale } = await params;
  const account = await getAccount();
  if (!account) redirect(`/${locale}/login`);
  redirect(`/${locale}${account.isAdmin ? '/admin' : ROLE_HOME[account.role]}`);
}
