import { setRequestLocale } from 'next-intl/server';
import DevInbox from '../../../../components/auth/DevInbox';

export default async function DevInboxPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ email?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { email } = await searchParams;
  return <DevInbox initialEmail={email} />;
}
