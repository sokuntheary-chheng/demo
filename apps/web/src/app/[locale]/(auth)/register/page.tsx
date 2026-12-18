import { setRequestLocale } from 'next-intl/server';
import { landingMetadata } from '../../../../components/landing/metadata';
import LandingPage from '../../../../components/pages/LandingPage';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return landingMetadata((await params).locale);
}

export default async function RegisterPage({ params }: { params: Promise<{ locale: string }> }) {
  setRequestLocale((await params).locale);
  return <LandingPage initialAuth="register" />;
}
