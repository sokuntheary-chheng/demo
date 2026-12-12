'use client';

import { createSupportMessageSchema, SUPPORT_KINDS, type SupportKind } from '@where2open/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Suspense, useState, type FormEvent } from 'react';
import { ApiRequestError, supportApi } from '../../lib/api';
import type { Translate } from '../../lib/format';
import { Badge, EmptyState, ErrorBox, Section, Spinner } from '../ui';

const FAQ = ['1', '2', '3', '4', '5', '6', '7'] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isKind(value: string | null): value is SupportKind {
  return SUPPORT_KINDS.includes(value as SupportKind);
}

function ContactForm() {
  const t = useTranslations() as Translate;
  const params = useSearchParams();
  const client = useQueryClient();
  const initialKind = params.get('kind');
  const analysisId = params.get('analysis');
  const runId = params.get('run');
  const [kind, setKind] = useState<SupportKind>(isKind(initialKind) ? initialKind : 'contact');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [place, setPlace] = useState(params.get('place') ?? '');
  const [rating, setRating] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const linked = analysisId && UUID.test(analysisId);
  const send = useMutation({
    mutationFn: supportApi.send,
    onSuccess: () => {
      setSent(true);
      setProblem(null);
      setSubject('');
      setMessage('');
      setRating('');
      void client.invalidateQueries({ queryKey: ['support', 'mine'] });
    },
    onError: (e) => {
      setSent(false);
      setProblem(e instanceof ApiRequestError && e.code === 'support_limit' ? t('Help.limit') : t('Help.failed'));
    },
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    setSent(false);
    const parsed = createSupportMessageSchema.safeParse({
      kind,
      subject,
      message,
      ...(kind === 'feedback' && rating ? { rating: Number(rating) } : {}),
      context: {
        ...(linked ? { analysisId } : {}),
        ...(linked && runId && UUID.test(runId) ? { runId } : {}),
        ...(kind === 'data_error' && place.trim() ? { place: place.trim() } : {}),
      },
    });
    if (!parsed.success) {
      const field = parsed.error.issues[0]?.path[0];
      setProblem(field === 'subject' ? t('Help.subjectError') : t('Help.messageError'));
      return;
    }
    setProblem(null);
    send.mutate(parsed.data);
  }

  return (
    <Section title={t('Help.formTitle')}>
      <form onSubmit={submit} className="grid max-w-xl gap-3" noValidate>
        <label className="grid gap-1">
          <span className="font-medium text-ink-soft">{t('Help.kind')}</span>
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as SupportKind)}
            className="rounded-lg border border-line bg-white px-3 py-2"
          >
            {SUPPORT_KINDS.map((k) => (
              <option key={k} value={k}>
                {t(`Support.kinds.${k}`)}
              </option>
            ))}
          </select>
        </label>
        {kind === 'data_error' && (
          <>
            <p className="rounded-lg bg-canvas p-3 text-muted">{t('Help.dataErrorHint')}</p>
            {linked && <p className="text-xs text-muted">{t('Help.forAnalysis')}</p>}
            <label className="grid gap-1">
              <span className="font-medium text-ink-soft">{t('Help.place')}</span>
              <input
                value={place}
                maxLength={200}
                onChange={(e) => setPlace(e.target.value)}
                className="rounded-lg border border-line px-3 py-2"
              />
            </label>
          </>
        )}
        <label className="grid gap-1">
          <span className="font-medium text-ink-soft">{t('Help.subject')}</span>
          <input
            value={subject}
            maxLength={150}
            onChange={(e) => setSubject(e.target.value)}
            className="rounded-lg border border-line px-3 py-2"
          />
        </label>
        <label className="grid gap-1">
          <span className="font-medium text-ink-soft">{t('Help.message')}</span>
          <textarea
            value={message}
            maxLength={4000}
            rows={5}
            onChange={(e) => setMessage(e.target.value)}
            className="rounded-lg border border-line px-3 py-2"
          />
        </label>
        {kind === 'feedback' && (
          <label className="grid gap-1">
            <span className="font-medium text-ink-soft">{t('Help.rating')}</span>
            <select
              value={rating}
              onChange={(e) => setRating(e.target.value)}
              className="rounded-lg border border-line bg-white px-3 py-2"
            >
              <option value="">{t('Help.noRating')}</option>
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {t('Help.ratingOption', { count: n })}
                </option>
              ))}
            </select>
          </label>
        )}
        {problem && <ErrorBox message={problem} />}
        {sent && (
          <p role="status" className="text-teal">
            {t('Help.sent')}
          </p>
        )}
        <div>
          <button
            type="submit"
            disabled={send.isPending}
            className="rounded-lg bg-brand px-4 py-2 font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
          >
            {t('Help.send')}
          </button>
        </div>
      </form>
    </Section>
  );
}

function MyMessages() {
  const t = useTranslations() as Translate;
  const query = useQuery({ queryKey: ['support', 'mine'], queryFn: supportApi.mine });
  return (
    <Section title={t('Help.mineTitle')}>
      {query.isPending && <Spinner label={t('Common.loading')} />}
      {query.isError && <ErrorBox message={t('Help.failed')} onRetry={() => query.refetch()} />}
      {query.data?.length === 0 && <EmptyState title={t('Help.mineEmpty')} />}
      <ul className="grid gap-2">
        {query.data?.map((m) => (
          <li key={m.id} className="rounded-lg border border-line p-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="brand">{t(`Support.kinds.${m.kind}`)}</Badge>
              <Badge tone={m.status === 'resolved' ? 'teal' : 'neutral'}>{t(`Support.statuses.${m.status}`)}</Badge>
              <span className="text-xs text-muted">{new Date(m.createdAt).toLocaleDateString()}</span>
            </div>
            <p className="mt-1 font-semibold">{m.subject}</p>
            <p className="whitespace-pre-wrap text-muted">{m.message}</p>
            {m.adminNote && (
              <p className="mt-2 rounded-lg bg-canvas p-2">
                <span className="font-semibold">{t('Help.reply')}: </span>
                {m.adminNote}
              </p>
            )}
          </li>
        ))}
      </ul>
    </Section>
  );
}

export default function Help() {
  const t = useTranslations() as Translate;
  return (
    <div className="mx-auto max-w-4xl space-y-5 p-6">
      <div>
        <h1 className="text-2xl font-bold">{t('Help.title')}</h1>
        <p className="text-muted">{t('Help.intro')}</p>
      </div>
      <Section title={t('Help.faqTitle')}>
        <div className="grid gap-2">
          {FAQ.map((n) => (
            <details key={n} className="rounded-lg border border-line p-3">
              <summary className="cursor-pointer font-semibold">{t(`Help.faq.q${n}`)}</summary>
              <p className="mt-2 text-muted">{t(`Help.faq.a${n}`)}</p>
            </details>
          ))}
        </div>
      </Section>
      <Suspense fallback={<Spinner label={t('Common.loading')} />}>
        <ContactForm />
      </Suspense>
      <MyMessages />
    </div>
  );
}
