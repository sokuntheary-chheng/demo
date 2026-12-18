'use client';

import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import Icon from '../shell/Icon';
import TeamBook from './TeamBook';
import TeamPortrait from './TeamPortrait';
import type { TeamMember } from './team';

export default function TeamGallery({
  members,
  photoAvailable,
}: {
  members: TeamMember[];
  photoAvailable: Record<string, boolean>;
}) {
  const t = useTranslations('Landing.team');
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const cardRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const lastIndex = useRef(0);

  const show = (index: number) => {
    lastIndex.current = index;
    setOpenIndex(index);
  };

  return (
    <>
      <ul aria-label={t('listLabel')} className="mt-12 grid gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-4">
        {members.map((member, i) => (
          <li key={member.id} className="w2o-reveal">
            <button
              type="button"
              ref={(el) => {
                cardRefs.current[i] = el;
              }}
              aria-haspopup="dialog"
              onClick={() => show(i)}
              className="group flex h-full w-full cursor-pointer flex-row overflow-hidden rounded-2xl border border-line bg-surface text-left shadow-sm transition hover:-translate-y-1 hover:border-brand/50 hover:shadow-lg sm:flex-col"
            >
              <span aria-hidden className="block w-28 shrink-0 overflow-hidden sm:w-full">
                <span className="block transition-transform duration-300 group-hover:scale-[1.03]">
                  <TeamPortrait
                    member={member}
                    available={photoAvailable[member.id] ?? false}
                    sizes="(min-width: 1024px) 280px, (min-width: 640px) 45vw, 112px"
                  />
                </span>
              </span>
              <span className="flex min-w-0 flex-1 flex-col justify-center gap-0.5 p-4">
                <span className="text-lg font-bold text-ink">{member.name}</span>
                <span className="text-sm text-muted">{member.field}</span>
                <span className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-brand">
                  {t('viewProfile')}
                  <Icon name="arrowRight" size={14} />
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <TeamBook
        members={members}
        photoAvailable={photoAvailable}
        index={openIndex}
        onIndexChange={show}
        onClose={() => setOpenIndex(null)}
        restoreFocus={() => cardRefs.current[lastIndex.current]?.focus()}
      />
    </>
  );
}
