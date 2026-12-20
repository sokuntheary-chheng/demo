'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { FEEDBACK_MESSAGE_MAX, FEEDBACK_TOPICS, type FeedbackTopic } from '@where2open/contracts';
import { useTranslations } from 'next-intl';
import { type FormEvent, useEffect, useId, useRef, useState } from 'react';
import { feedbackApi } from '../../lib/api';
import {
  EMPTY_FEEDBACK,
  feedbackFailure,
  validateFeedback,
  type FeedbackFailure,
  type FeedbackField,
  type FeedbackFieldError,
  type FeedbackForm,
} from '../../lib/feedback';
import Icon from '../shell/Icon';

const STAR = 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3z';
const SEND = 'M21 3L10 14M21 3l-7 18-4-7-7-4z';
const SUCCESS_MS = 6000;
const ERROR_MS = 10000;
const MESSAGE_MAX_HEIGHT_PX = 192;

type Toast = { tone: 'success' | 'error'; text: string };

function Glyph({ path, size = 18, fill = 'none' }: { path: string; size?: number; fill?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill={fill}
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={path} />
    </svg>
  );
}

const fieldClass =
  'w-full rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-ink placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand aria-[invalid=true]:border-danger';

export default function FeedbackDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations('Feedback');
  const ids = { message: useId(), email: useId(), messageError: useId(), emailError: useId(), topicError: useId() };
  const [form, setForm] = useState<FeedbackForm>(EMPTY_FEEDBACK);
  const [errors, setErrors] = useState<Partial<Record<FeedbackField, FeedbackFieldError>>>({});
  const [failure, setFailure] = useState<FeedbackFailure | null>(null);
  const [sending, setSending] = useState(false);
  const [hoverRating, setHoverRating] = useState(0);
  const [toast, setToast] = useState<Toast | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);

  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    [],
  );

  useEffect(() => {
    const box = messageRef.current;
    if (!box) return;
    box.style.height = 'auto';
    box.style.height = `${Math.min(box.scrollHeight + 2, MESSAGE_MAX_HEIGHT_PX)}px`;
  }, [form.message, open]);

  function showToast(next: Toast) {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(next);
    toastTimer.current = setTimeout(() => setToast(null), next.tone === 'success' ? SUCCESS_MS : ERROR_MS);
  }

  function dismissToast() {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(null);
  }

  function update<K extends keyof FeedbackForm>(key: K, value: FeedbackForm[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (key === 'topic' || key === 'message' || key === 'email') setErrors((prev) => ({ ...prev, [key]: undefined }));
    setFailure(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    const found = validateFeedback(form);
    setErrors(found);
    if (found.message) return void messageRef.current?.focus();
    if (found.email) return void emailRef.current?.focus();
    if (found.topic) return;

    if (!navigator.onLine) {
      setFailure('offline');
      showToast({ tone: 'error', text: t('failure.offline') });
      return;
    }
    setSending(true);
    setFailure(null);
    try {
      await feedbackApi.send({
        topic: form.topic as FeedbackTopic,
        rating: form.rating ?? undefined,
        message: form.message.trim(),
        email: form.email.trim() || undefined,
        website: form.website || undefined,
      });
      setForm(EMPTY_FEEDBACK);
      setErrors({});
      onOpenChange(false);
      showToast({ tone: 'success', text: t('toast.sent') });
    } catch (error) {
      const kind = feedbackFailure(error, navigator.onLine);
      setFailure(kind);
      showToast({ tone: 'error', text: t(`failure.${kind}`) });
    } finally {
      setSending(false);
    }
  }

  const shownRating = hoverRating || form.rating || 0;

  return (
    <>
      <Dialog.Root open={open} onOpenChange={onOpenChange}>
        <Dialog.Portal>
          <Dialog.Overlay className="w2o-fade fixed inset-0 z-[2000] bg-[#0A2A52]/40 backdrop-blur-md" />
          <Dialog.Content
            aria-describedby={undefined}
            className="fixed left-1/2 top-1/2 z-[2001] max-h-[94dvh] w-[calc(100vw-1.5rem)] max-w-[720px] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-line bg-surface p-5 shadow-2xl focus:outline-none sm:p-8"
          >
            <div className="text-center">
              <Dialog.Title className="inline-block rounded-full border border-brand/30 bg-brand-soft px-5 py-1.5 text-sm font-semibold uppercase tracking-wide text-brand-dark dark:text-brand sm:text-base">
                {t('badge')}
              </Dialog.Title>
            </div>

            <form onSubmit={submit} noValidate className="mt-6 space-y-6">
              <fieldset aria-describedby={errors.topic ? ids.topicError : undefined}>
                <legend className="font-semibold text-ink">{t('topic.label')}</legend>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {FEEDBACK_TOPICS.map((topic) => (
                    <span key={topic} className="relative flex">
                      <input
                        type="radio"
                        id={`${ids.message}-${topic}`}
                        name="feedback-topic"
                        value={topic}
                        checked={form.topic === topic}
                        onChange={() => update('topic', topic)}
                        className="peer sr-only"
                      />
                      <label
                        htmlFor={`${ids.message}-${topic}`}
                        className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-line bg-surface px-3 py-2 text-center font-medium text-ink hover:bg-brand-soft peer-checked:border-brand peer-checked:bg-brand-soft peer-checked:text-brand-dark peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand dark:peer-checked:text-brand"
                      >
                        {t(`topic.${topic}`)}
                      </label>
                    </span>
                  ))}
                </div>
                {errors.topic && (
                  <p id={ids.topicError} role="alert" className="mt-2 text-sm font-medium text-danger">
                    {t(`error.${errors.topic}`)}
                  </p>
                )}
              </fieldset>

              <fieldset>
                <legend className="font-semibold text-ink">{t('rating.label')}</legend>
                <div className="mt-3 flex items-center justify-center gap-3">
                  <span aria-hidden className="text-xs text-muted">
                    {t('rating.low')}
                  </span>
                  <div className="flex items-center" onMouseLeave={() => setHoverRating(0)}>
                    {[1, 2, 3, 4, 5].map((value) => (
                      <span key={value} className="relative">
                        <input
                          type="radio"
                          id={`${ids.email}-star-${value}`}
                          name="feedback-rating"
                          value={value}
                          checked={form.rating === value}
                          onChange={() => update('rating', value)}
                          className="peer sr-only"
                        />
                        <label
                          htmlFor={`${ids.email}-star-${value}`}
                          onMouseEnter={() => setHoverRating(value)}
                          title={t('rating.star', { count: value })}
                          className={`grid h-11 w-9 cursor-pointer place-items-center rounded-lg peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand ${
                            value <= shownRating ? 'text-amber' : 'text-muted'
                          }`}
                        >
                          <span className="sr-only">{t('rating.star', { count: value })}</span>
                          <Glyph path={STAR} size={30} fill={value <= shownRating ? 'currentColor' : 'none'} />
                        </label>
                      </span>
                    ))}
                  </div>
                  <span aria-hidden className="text-xs text-muted">
                    {t('rating.high')}
                  </span>
                </div>
              </fieldset>

              <div>
                <label htmlFor={ids.message} className="font-semibold text-ink">
                  {t('message.label')}
                </label>
                <textarea
                  ref={messageRef}
                  id={ids.message}
                  rows={2}
                  maxLength={FEEDBACK_MESSAGE_MAX}
                  value={form.message}
                  onChange={(e) => update('message', e.target.value)}
                  placeholder={t('message.placeholder')}
                  aria-invalid={errors.message ? true : undefined}
                  aria-describedby={errors.message ? ids.messageError : undefined}
                  className={`${fieldClass} mt-2 max-h-48 min-h-[5rem] resize-none overflow-y-auto`}
                />
                {errors.message && (
                  <p id={ids.messageError} role="alert" className="mt-1.5 text-sm font-medium text-danger">
                    {t(`error.${errors.message}`)}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor={ids.email} className="font-semibold text-ink">
                  {t('email.label')}
                </label>
                <input
                  ref={emailRef}
                  id={ids.email}
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  value={form.email}
                  onChange={(e) => update('email', e.target.value)}
                  placeholder={t('email.placeholder')}
                  aria-invalid={errors.email ? true : undefined}
                  aria-describedby={errors.email ? ids.emailError : undefined}
                  className={`${fieldClass} mt-2`}
                />
                {errors.email && (
                  <p id={ids.emailError} role="alert" className="mt-1.5 text-sm font-medium text-danger">
                    {t(`error.${errors.email}`)}
                  </p>
                )}
              </div>

              <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
                <label>
                  {t('honeypot')}
                  <input
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={form.website}
                    onChange={(e) => update('website', e.target.value)}
                  />
                </label>
              </div>

              {failure && (
                <p
                  role="alert"
                  className="rounded-lg border border-danger/40 bg-danger/10 px-3.5 py-2.5 text-sm font-medium text-danger"
                >
                  {t(`failure.${failure}`)}
                </p>
              )}

              <div>
                <button
                  type="submit"
                  disabled={sending}
                  className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-brand px-4 py-3 font-semibold text-white hover:bg-brand-dark disabled:cursor-wait disabled:opacity-70"
                >
                  <Glyph path={SEND} />
                  {sending ? t('sending') : t('submit')}
                </button>
                <p className="mt-2 text-center text-xs text-muted">{t('privacy')}</p>
              </div>
            </form>

            <Dialog.Close
              aria-label={t('close')}
              className="absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-lg text-muted hover:bg-brand-soft hover:text-ink"
            >
              <Icon name="close" size={20} />
            </Dialog.Close>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {toast && (
        <div className="pointer-events-none fixed inset-x-0 top-4 z-[2100] flex justify-center px-3">
          <div
            role={open ? undefined : toast.tone === 'error' ? 'alert' : 'status'}
            aria-hidden={open ? true : undefined}
            className={`pointer-events-auto flex max-w-md items-start gap-3 rounded-xl border px-4 py-3 shadow-xl ${
              toast.tone === 'success' ? 'border-teal/40 bg-surface text-ink' : 'border-danger/50 bg-surface text-ink'
            }`}
          >
            <span
              className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-white ${toast.tone === 'success' ? 'bg-teal' : 'bg-danger'}`}
            >
              <Icon name={toast.tone === 'success' ? 'check' : 'close'} size={14} />
            </span>
            <p className="flex-1 text-sm font-medium">{toast.text}</p>
            <button
              type="button"
              onClick={dismissToast}
              aria-label={t('toast.dismiss')}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-muted hover:text-ink"
            >
              <Icon name="close" size={14} />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
