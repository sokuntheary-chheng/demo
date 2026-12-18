import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

export async function landingMetadata(locale: string): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: 'Landing.meta' });
  return {
    title: t('title'),
    description: t('description'),
    openGraph: { title: t('title'), description: t('description'), type: 'website', locale },
  };
}
