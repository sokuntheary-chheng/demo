'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { useTranslations } from 'next-intl';
import Icon from '../shell/Icon';
import TeamPortrait from './TeamPortrait';
import { TBD, type TeamMember } from './team';

function Value({ children }: { children: string }) {
  return children === TBD ? <span className="italic text-muted">{children}</span> : <>{children}</>;
}

function Heading({ children }: { children: string }) {
  return <h3 className="text-xs font-bold uppercase tracking-wide text-brand-dark dark:text-brand">{children}</h3>;
}

const navButton =
  'inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 font-semibold text-ink-soft hover:bg-brand-soft disabled:cursor-not-allowed disabled:opacity-40';

/** The open-book profile: portrait page on the left, written page on the right, stacked on phones. */
export default function TeamBook({
  members,
  photoAvailable,
  index,
  onIndexChange,
  onClose,
  restoreFocus,
}: {
  members: TeamMember[];
  photoAvailable: Record<string, boolean>;
  index: number | null;
  onIndexChange: (index: number) => void;
  onClose: () => void;
  restoreFocus: () => void;
}) {
  const t = useTranslations('Landing.team');
  const member = index === null ? null : members[index];
  const links = member
    ? ([
        { key: 'linkedin', href: member.links.linkedin },
        { key: 'github', href: member.links.github },
      ] as const).filter((l) => l.href.length > 0)
    : [];
  const hasPlaceholder =
    member !== null && [member.role, member.bio, ...member.contributions, ...member.skills].includes(TBD);

  return (
    <Dialog.Root open={member !== null} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="w2o-fade fixed inset-0 z-[2000] bg-[#0A2A52]/60 backdrop-blur-[2px]" />
        <Dialog.Content
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            restoreFocus();
          }}
          className="w2o-book fixed left-1/2 top-1/2 z-[2001] flex max-h-[94dvh] w-[calc(100vw-1rem)] max-w-5xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl shadow-2xl shadow-black/40 focus:outline-none sm:w-[calc(100vw-2rem)]"
        >
          {member && (
            <>
              <Dialog.Title className="sr-only">{t('modal.label', { name: member.name })}</Dialog.Title>
              <Dialog.Description className="sr-only">{t('modal.description')}</Dialog.Description>
              <Dialog.Close
                aria-label={t('modal.close')}
                className="absolute right-3 top-3 z-20 grid h-11 w-11 place-items-center rounded-full bg-surface/90 text-ink shadow hover:bg-brand-soft"
              >
                <Icon name="close" size={20} />
              </Dialog.Close>
              <div className="relative grid min-h-0 flex-1 overflow-y-auto bg-surface md:grid-cols-2 md:overflow-hidden">
                <div className="flex flex-col bg-gradient-to-br from-brand-soft to-canvas md:overflow-y-auto md:shadow-[inset_-18px_0_24px_-18px_rgba(10,42,82,0.28)]">
                  <div className="mx-auto w-full max-w-[17rem] p-5 pb-3 sm:max-w-xs md:max-w-sm md:p-8 md:pb-4">
                    <div className="overflow-hidden rounded-lg border-4 border-surface shadow-lg">
                      <TeamPortrait
                        member={member}
                        available={photoAvailable[member.id] ?? false}
                        sizes="(min-width: 768px) 384px, 272px"
                        priority
                      />
                    </div>
                  </div>
                  <div className="px-6 pb-6 text-center md:px-8 md:pb-8">
                    <p className="text-2xl font-extrabold text-ink md:text-3xl">{member.name}</p>
                    <p className="mt-1 font-semibold text-brand-dark dark:text-brand">
                      <Value>{member.role}</Value>
                    </p>
                    <p className="mt-1 text-sm text-muted">{member.field}</p>
                    <p className="text-sm text-muted">{t('yearAt', { year: member.year, institute: member.institute })}</p>
                    {member.quote && (
                      <blockquote className="mt-4 border-t border-line pt-4 italic text-ink-soft">“{member.quote}”</blockquote>
                    )}
                  </div>
                </div>

                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-y-0 left-1/2 hidden w-px -translate-x-1/2 bg-gradient-to-b from-transparent via-ink/25 to-transparent md:block"
                />

                <div className="flex flex-col bg-surface md:overflow-y-auto md:shadow-[inset_18px_0_24px_-18px_rgba(10,42,82,0.14)]">
                  <div className="grid flex-1 content-start gap-5 p-6 md:p-8">
                    <section className="grid gap-1.5">
                      <Heading>{t('modal.about')}</Heading>
                      <p className="text-ink-soft">
                        <Value>{member.bio}</Value>
                      </p>
                    </section>
                    <section className="grid gap-1.5">
                      <Heading>{t('modal.contributions')}</Heading>
                      <ul className="grid list-disc gap-1 pl-5 text-ink-soft">
                        {member.contributions.map((c) => (
                          <li key={c}>
                            <Value>{c}</Value>
                          </li>
                        ))}
                      </ul>
                    </section>
                    <section className="grid gap-1.5">
                      <Heading>{t('modal.skills')}</Heading>
                      <ul className="flex flex-wrap gap-2">
                        {member.skills.map((s) => (
                          <li key={s} className="rounded-full border border-line bg-canvas px-3 py-1 text-sm text-ink-soft">
                            <Value>{s}</Value>
                          </li>
                        ))}
                      </ul>
                    </section>
                    <section className="grid gap-1.5">
                      <Heading>{t('modal.links')}</Heading>
                      {links.length > 0 ? (
                        <ul className="flex flex-wrap gap-2">
                          {links.map((l) => (
                            <li key={l.key}>
                              <a
                                href={l.href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex min-h-11 items-center rounded-lg border border-line px-4 font-semibold text-brand hover:bg-brand-soft"
                              >
                                {t(`modal.${l.key}`)}
                              </a>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-sm text-muted">{t('modal.noLinks')}</p>
                      )}
                    </section>
                    {hasPlaceholder && <p className="text-sm text-muted">{t('modal.tbd')}</p>}
                  </div>
                  <div className="sticky bottom-0 flex items-center justify-between gap-2 border-t border-line bg-surface/95 p-3 backdrop-blur md:p-4">
                    <button
                      type="button"
                      aria-label={t('modal.previous')}
                      className={navButton}
                      disabled={index === 0}
                      onClick={() => onIndexChange((index ?? 0) - 1)}
                    >
                      <span className="rotate-180">
                        <Icon name="arrowRight" size={16} />
                      </span>
                      <span className="hidden sm:inline">{t('modal.previous')}</span>
                    </button>
                    <span aria-live="polite" className="whitespace-nowrap text-sm font-medium text-muted">
                      {t('modal.position', { n: (index ?? 0) + 1, total: members.length })}
                    </span>
                    <button
                      type="button"
                      aria-label={t('modal.next')}
                      className={navButton}
                      disabled={index === members.length - 1}
                      onClick={() => onIndexChange((index ?? 0) + 1)}
                    >
                      <span className="hidden sm:inline">{t('modal.next')}</span>
                      <Icon name="arrowRight" size={16} />
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
