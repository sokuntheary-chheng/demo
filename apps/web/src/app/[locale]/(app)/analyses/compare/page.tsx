import { setRequestLocale } from 'next-intl/server';
import { z } from 'zod';
import CompareRadii from '../../../../../components/runs/CompareRadii';
import { notFound } from 'next/navigation';

const idSchema = z.string().uuid();

export default async function CompareRadiiPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ a?: string; b?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { a, b } = await searchParams;
  const first = idSchema.safeParse(a);
  const second = idSchema.safeParse(b);
  if (!first.success || !second.success) notFound();
  return <CompareRadii a={first.data} b={second.data} />;
}
