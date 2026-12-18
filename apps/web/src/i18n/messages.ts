import type { AbstractIntlMessages } from 'next-intl';
import en from '../../messages/en.json';

type Tree = { [key: string]: string | Tree };

/** Keys missing from a translation fall back to English, so a half-translated locale never shows raw keys. */
export function mergeMessages(base: Tree, over: Tree): Tree {
  const out: Tree = { ...base };
  for (const [key, value] of Object.entries(over)) {
    const current = out[key];
    out[key] = typeof value === 'object' && typeof current === 'object' ? mergeMessages(current, value) : value;
  }
  return out;
}

export async function loadMessages(locale: string): Promise<AbstractIntlMessages> {
  if (locale === 'en') return en;
  const local = (await import(`../../messages/${locale}.json`)).default as Tree;
  return mergeMessages(en as Tree, local);
}
