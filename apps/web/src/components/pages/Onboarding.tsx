'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { usePathname, useRouter } from '../../i18n/navigation';
import { authApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { api } from '../../lib/api';
import type { Translate } from '../../lib/format';
import type { BusinessType } from '../../lib/types';
import { ErrorBox } from '../ui';

const MAX_INTERESTS = 10;

export default function Onboarding() {
  const t = useTranslations() as Translate;
  const router = useRouter();
  const pathname = usePathname();
  const { state, setUser } = useAuth();
  const [language, setLanguage] = useState<'en' | 'km'>(state.status === 'signedIn' ? state.user.language : 'en');
  const [types, setTypes] = useState<BusinessType[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .businessTypes()
      .then(setTypes)
      .catch(() => setTypes([]));
  }, []);

  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length < MAX_INTERESTS ? [...p, id] : p));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(false);
    try {
      setUser(await authApi.onboarding({ language, businessInterests: picked }));
      router.replace('/dashboard', { locale: language });
    } catch {
      setError(true);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mx-auto max-w-3xl space-y-5 p-6" data-path={pathname}>
      <div>
        <h1 className="text-2xl font-bold">{t('Onboarding.title')}</h1>
        <p className="text-muted">{t('Onboarding.intro')}</p>
      </div>

      <fieldset className="rounded-xl border border-line bg-surface p-4">
        <legend className="px-1 font-semibold">{t('Onboarding.language')}</legend>
        <div className="flex gap-4">
          {(['en', 'km'] as const).map((l) => (
            <label key={l} className="flex items-center gap-2">
              <input type="radio" name="language" checked={language === l} onChange={() => setLanguage(l)} />
              {t(`Language.${l}`)}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="rounded-xl border border-line bg-surface p-4">
        <legend className="px-1 font-semibold">{t('Onboarding.interests')}</legend>
        <p className="mb-2 text-xs text-muted">{t('Onboarding.interestsHint', { max: MAX_INTERESTS })}</p>
        <div className="flex flex-wrap gap-2">
          {types.map((b) => (
            <label
              key={b.id}
              className={`cursor-pointer rounded-full border px-3 py-1 ${picked.includes(b.id) ? 'border-brand bg-brand-soft font-semibold' : 'border-line'}`}
            >
              <input
                type="checkbox"
                className="sr-only"
                checked={picked.includes(b.id)}
                onChange={() => toggle(b.id)}
              />
              {b.name}
            </label>
          ))}
        </div>
      </fieldset>

      <section className="rounded-xl border border-line bg-surface p-4">
        <h2 className="font-semibold">{t('Onboarding.guideTitle')}</h2>
        <ul className="mt-1 list-disc pl-5 text-muted">
          {(['g1', 'g2', 'g3'] as const).map((k) => (
            <li key={k}>{t(`Onboarding.guide.${k}`)}</li>
          ))}
        </ul>
      </section>

      {error && <ErrorBox message={t('Auth.errors.generic')} />}
      <button
        type="submit"
        disabled={busy}
        className="rounded-lg bg-brand px-5 py-2 font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
      >
        {t('Onboarding.submit')}
      </button>
    </form>
  );
}
