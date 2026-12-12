'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { changePasswordSchema, updateProfileSchema } from '@where2open/contracts';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { accountApi, ApiRequestError, authApi, type SessionItem } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useEmailDisabled } from '../../lib/queries';
import { authFieldErrorText } from '../../lib/form-errors';
import type { Translate } from '../../lib/format';
import Field, { SubmitButton } from '../auth/Field';
import ConfirmDialog from '../ConfirmDialog';
import { Badge, ErrorBox } from '../ui';

type ProfileValues = z.infer<typeof updateProfileSchema>;
type PasswordValues = z.infer<typeof changePasswordSchema>;

function ProfileSection() {
  const t = useTranslations() as Translate;
  const { state, setUser } = useAuth();
  const user = state.status === 'signedIn' ? state.user : null;
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ProfileValues>({
    resolver: zodResolver(updateProfileSchema),
    defaultValues: { fullName: user?.fullName ?? '', language: user?.language ?? 'en' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setSaved(false);
    setError(false);
    try {
      setUser(await authApi.updateProfile(values));
      setSaved(true);
    } catch {
      setError(true);
    }
  });

  return (
    <section className="rounded-xl border border-line bg-white p-4">
      <h2 className="text-lg font-semibold">{t('Settings.profile.title')}</h2>
      <form onSubmit={onSubmit} noValidate className="mt-3 grid max-w-md gap-3">
        <Field
          label={t('Auth.fullName')}
          error={authFieldErrorText(t, errors.fullName, 'text')}
          {...register('fullName')}
        />
        <div className="grid gap-1">
          <label htmlFor="settings-language" className="font-medium text-ink-soft">
            {t('Settings.profile.language')}
          </label>
          <select
            id="settings-language"
            className="rounded-lg border border-line bg-white px-3 py-2"
            {...register('language')}
          >
            <option value="en">{t('Language.en')}</option>
            <option value="km">{t('Language.km')}</option>
          </select>
        </div>
        <p className="text-xs text-muted">{t('Settings.profile.emailNote', { email: user?.email ?? '' })}</p>
        {error && <ErrorBox message={t('Auth.errors.generic')} />}
        {saved && (
          <p role="status" className="text-teal">
            {t('Settings.profile.saved')}
          </p>
        )}
        <SubmitButton busy={isSubmitting}>{t('Settings.profile.save')}</SubmitButton>
      </form>
    </section>
  );
}

function PasswordSection() {
  const t = useTranslations() as Translate;
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<PasswordValues>({ resolver: zodResolver(changePasswordSchema) });

  const onSubmit = handleSubmit(async (values) => {
    setDone(false);
    setError(null);
    try {
      await authApi.changePassword(values);
      reset();
      setDone(true);
    } catch (e) {
      setError(
        e instanceof ApiRequestError && e.code === 'wrong_password'
          ? t('Settings.password.wrong')
          : t('Auth.errors.generic'),
      );
    }
  });

  return (
    <section className="rounded-xl border border-line bg-white p-4">
      <h2 className="text-lg font-semibold">{t('Settings.password.title')}</h2>
      <form onSubmit={onSubmit} noValidate className="mt-3 grid max-w-md gap-3">
        <Field
          label={t('Settings.password.current')}
          type="password"
          autoComplete="current-password"
          error={authFieldErrorText(t, errors.currentPassword, 'text')}
          {...register('currentPassword')}
        />
        <Field
          label={t('Settings.password.new')}
          type="password"
          autoComplete="new-password"
          hint={t('Auth.register.passwordHint', { min: 10 })}
          error={authFieldErrorText(t, errors.newPassword, 'password')}
          {...register('newPassword')}
        />
        {error && <ErrorBox message={error} />}
        {done && (
          <p role="status" className="text-teal">
            {t('Settings.password.done')}
          </p>
        )}
        <SubmitButton busy={isSubmitting}>{t('Settings.password.submit')}</SubmitButton>
      </form>
    </section>
  );
}

function SessionsSection() {
  const t = useTranslations('Settings.sessions');
  const [items, setItems] = useState<SessionItem[] | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(() => {
    authApi
      .sessions()
      .then(setItems)
      .catch(() => setError(true));
  }, []);

  useEffect(load, [load]);

  return (
    <section className="rounded-xl border border-line bg-white p-4">
      <h2 className="text-lg font-semibold">{t('title')}</h2>
      <p className="text-muted">{t('intro')}</p>
      {error && <ErrorBox message={t('failed')} onRetry={load} />}
      <ul className="mt-3 grid gap-2">
        {items?.map((s) => (
          <li
            key={s.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line p-3"
          >
            <div className="min-w-0">
              <p className="truncate font-medium">{s.userAgent ?? t('unknownDevice')}</p>
              <p className="text-xs text-muted">
                {s.ip ?? '–'} · {t('lastSeen', { date: new Date(s.lastSeenAt).toLocaleString() })}
              </p>
            </div>
            {s.current ? (
              <Badge tone="teal">{t('current')}</Badge>
            ) : (
              <button
                type="button"
                className="rounded-md border border-danger/40 px-3 py-1 font-semibold text-danger hover:bg-danger-soft"
                onClick={async () => {
                  await authApi.revokeSession(s.id).catch(() => undefined);
                  load();
                }}
              >
                {t('revoke')}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function EmailSection() {
  const t = useTranslations('Settings.email');
  const tRoot = useTranslations() as Translate;
  const emailDisabled = useEmailDisabled();
  const [newEmail, setNewEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setSent(false);
    setError(null);
    try {
      await accountApi.requestEmailChange({ newEmail: newEmail.trim(), password });
      setSent(true);
      setPassword('');
    } catch (e) {
      setError(
        e instanceof ApiRequestError && e.code === 'wrong_password'
          ? t('wrong')
          : e instanceof ApiRequestError && e.status === 422
            ? t('same')
            : tRoot('Auth.errors.generic'),
      );
    } finally {
      setBusy(false);
    }
  }

  if (emailDisabled) {
    return (
      <section className="rounded-xl border border-line bg-white p-4">
        <h2 className="text-lg font-semibold">{t('title')}</h2>
        <p className="text-muted">{t('disabled')}</p>
      </section>
    );
  }

  return (
    <section className="rounded-xl border border-line bg-white p-4">
      <h2 className="text-lg font-semibold">{t('title')}</h2>
      <p className="text-muted">{t('intro')}</p>
      <form onSubmit={submit} className="mt-3 grid max-w-md gap-3">
        <Field
          label={t('new')}
          type="email"
          autoComplete="email"
          required
          value={newEmail}
          onChange={(e) => setNewEmail(e.target.value)}
        />
        <Field
          label={t('password')}
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error && <ErrorBox message={error} />}
        {sent && (
          <p role="status" className="text-teal">
            {t('sent')}
          </p>
        )}
        <SubmitButton busy={busy}>{t('submit')}</SubmitButton>
      </form>
    </section>
  );
}

function DataSection() {
  const t = useTranslations('Settings.data');
  const { signOut } = useAuth();
  const [password, setPassword] = useState('');
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await accountApi.deleteAccount(password);
      await signOut();
    } catch (e) {
      setBusy(false);
      setError(
        e instanceof ApiRequestError && e.code === 'wrong_password'
          ? t('wrong')
          : e instanceof ApiRequestError && e.code === 'last_super_admin'
            ? t('lastAdmin')
            : t('failed'),
      );
    }
  }

  return (
    <section className="rounded-xl border border-line bg-white p-4">
      <h2 className="text-lg font-semibold">{t('title')}</h2>
      <p className="text-muted">{t('intro')}</p>
      <a
        href={accountApi.exportUrl()}
        download
        className="mt-3 inline-block rounded-lg border border-line px-4 py-2 font-semibold hover:bg-brand-soft"
      >
        {t('download')}
      </a>
      <div className="mt-6 rounded-lg border border-danger/30 p-4">
        <h3 className="font-semibold text-danger">{t('dangerTitle')}</h3>
        <p className="text-muted">{t('dangerIntro')}</p>
        <div className="mt-3 grid max-w-md gap-3">
          <Field
            label={t('password')}
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Field label={t('typeDelete')} value={typed} onChange={(e) => setTyped(e.target.value)} />
          {error && <ErrorBox message={error} />}
          {password && typed === 'DELETE' ? (
            <div>
              <ConfirmDialog
                trigger={t('confirm')}
                title={t('confirmTitle')}
                body={t('confirmBody')}
                confirmLabel={t('confirm')}
                cancelLabel={t('cancel')}
                busy={busy}
                onConfirm={remove}
              />
            </div>
          ) : (
            <div>
              <button
                type="button"
                disabled
                className="rounded-lg border border-danger/40 px-4 py-2 font-semibold text-danger opacity-60"
              >
                {t('confirm')}
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export default function Settings() {
  const t = useTranslations('Settings');
  return (
    <div className="mx-auto max-w-4xl space-y-5 p-6">
      <h1 className="text-2xl font-bold">{t('title')}</h1>
      <ProfileSection />
      <EmailSection />
      <PasswordSection />
      <SessionsSection />
      <DataSection />
    </div>
  );
}
