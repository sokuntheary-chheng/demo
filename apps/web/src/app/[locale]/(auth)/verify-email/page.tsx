import { setRequestLocale } from 'next-intl/server';
import VerifyEmail from '../../../../components/auth/VerifyEmail';

export default async function VerifyEmailPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { token } = await searchParams;
  return <VerifyEmail token={token} />;
}
