import { setRequestLocale } from 'next-intl/server';
import ConfirmEmailChange from '../../../../components/auth/ConfirmEmailChange';

export default async function ConfirmEmailChangePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { token } = await searchParams;
  return <ConfirmEmailChange token={token} />;
}
