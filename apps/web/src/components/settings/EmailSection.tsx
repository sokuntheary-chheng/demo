'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { accountApi, ApiRequestError } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import type { Translate } from '../../lib/format';
import { useEmailDisabled } from '../../lib/queries';
import { useDisplay } from '../../lib/use-display';
import Field from '../auth/Field';
import ConfirmDialog from '../ConfirmDialog';
import { Badge, ErrorBox } from '../ui';
import { SecondaryButton, SettingsSection, SubmitDisabled, SuccessNote } from './parts';

const PENDING_KEY = ['settings', 'email-change'];

export default function EmailSection() {
  const t = useTranslations() as Translate;
  const { state } = useAuth();
  const user = state.status === 'signedIn' ? state.user : null;
  const emailDisabled = useEmailDisabled();
  const display = useDisplay();
  const queryClient = useQueryClient();
  const pending = useQuery({ queryKey: PENDING_KEY, queryFn: accountApi.pendingEmailChange });
  const [newEmail, setNewEmail] = useState('');
  const [password, setPassword] = useState('');
  const [notice, setNotice] = useState<'sent' | 'resent' | 'cancelled' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fail = (e: unknown) => {
    setNotice(null);
    setError(
      e instanceof ApiRequestError && e.code === 'wrong_password'
        ? t('Settings.email.wrong')
        : e instanceof ApiRequestError && e.status === 422
          ? t('Settings.email.same')
          : e instanceof ApiRequestError && e.status === 429
            ? t('Settings.rateLimited')
            : e instanceof ApiRequestError && e.code === 'email_disabled'
              ? t('Settings.email.disabled')
              : t('Auth.errors.generic'),
    );
  };

  const request = useMutation({
    mutationFn: () => accountApi.requestEmailChange({ newEmail: newEmail.trim(), password }),
    onSuccess: async () => {
      setError(null);
      setNotice('sent');
      setPassword('');
      setNewEmail('');
      await queryClient.invalidateQueries({ queryKey: PENDING_KEY });
    },
    onError: fail,
  });
  const resend = useMutation({
    mutationFn: accountApi.resendEmailChange,
    onSuccess: () => {
      setError(null);
      setNotice('resent');
    },
    onError: fail,
  });
  const cancel = useMutation({
    mutationFn: accountApi.cancelEmailChange,
    onSuccess: async () => {
      setError(null);
      setNotice('cancelled');
      await queryClient.invalidateQueries({ queryKey: PENDING_KEY });
    },
    onError: fail,
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    request.mutate();
  }

  const busy = request.isPending || resend.isPending || cancel.isPending;

  return (
    <SettingsSection id="email" title={t('Settings.email.title')} description={t('Settings.email.intro')}>
      <dl className="grid max-w-md gap-1">
        <dt className="text-xs font-medium text-muted">{t('Settings.email.current')}</dt>
        <dd className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{user?.email}</span>
          <Badge tone={user?.emailVerified ? 'teal' : 'amber'}>
            {user?.emailVerified ? t('Settings.email.verified') : t('Settings.email.unverified')}
          </Badge>
        </dd>
      </dl>

      {pending.isError && <ErrorBox message={t('Settings.email.loadFailed')} onRetry={() => pending.refetch()} />}

      {pending.data && (
        <div className="mt-4 max-w-md rounded-lg border border-line bg-canvas p-3" aria-live="polite">
          <p className="font-medium">{t('Settings.email.pendingTitle', { email: pending.data.newEmail })}</p>
          <p className="text-xs text-muted">
            {t('Settings.email.pendingNote', { date: display.dateTime(pending.data.expiresAt) })}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {!emailDisabled && (
              <SecondaryButton disabled={busy} onClick={() => resend.mutate()}>
                {t('Settings.email.resend')}
              </SecondaryButton>
            )}
            <ConfirmDialog
              trigger={t('Settings.email.cancel')}
              title={t('Settings.email.cancelTitle')}
              body={t('Settings.email.cancelBody', { email: pending.data.newEmail })}
              confirmLabel={t('Settings.email.cancel')}
              cancelLabel={t('Settings.keep')}
              busy={busy}
              onConfirm={() => cancel.mutate()}
              triggerClassName="rounded-lg border border-line px-4 py-2 font-semibold hover:bg-brand-soft"
            />
          </div>
        </div>
      )}

      {emailDisabled ? (
        <p className="mt-4 text-muted">{t('Settings.email.disabled')}</p>
      ) : (
        <form onSubmit={submit} className="mt-4 grid max-w-md gap-3">
          <Field
            label={t('Settings.email.new')}
            type="email"
            autoComplete="email"
            maxLength={255}
            required
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
          />
          <Field
            label={t('Settings.email.password')}
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {error && <ErrorBox message={error} />}
          {notice && <SuccessNote>{t(`Settings.email.notice.${notice}`)}</SuccessNote>}
          <div>
            <SubmitDisabled busy={request.isPending} disabled={busy || !newEmail.trim() || !password}>
              {t('Settings.email.submit')}
            </SubmitDisabled>
          </div>
        </form>
      )}
      {emailDisabled && error && <ErrorBox message={error} />}
    </SettingsSection>
  );
}
