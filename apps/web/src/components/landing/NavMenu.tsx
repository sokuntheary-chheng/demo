'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { Link } from '../../i18n/navigation';
import { NAV_GROUPS, SECTION_IDS, type NavGroup, type NavTarget } from './content';

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** "Home" goes to the very top of the page, not to the start of the content under the fixed header. */
export function toTop(event: MouseEvent<HTMLAnchorElement>) {
  event.preventDefault();
  window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
}

function scrollToId(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  window.dispatchEvent(new CustomEvent('w2o:reveal', { detail: id }));
  el.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
  el.setAttribute('tabindex', '-1');
  el.focus({ preventScroll: true });
}

const topLevel = 'inline-flex min-h-10 items-center gap-1 rounded-md px-3 py-2 font-medium hover:bg-brand-soft hover:text-brand';
const topLevelOn = 'bg-brand-soft text-brand-dark dark:text-brand';
const topLevelOff = 'text-ink-soft';
const panelItem =
  'flex min-h-10 w-full items-center rounded-lg px-3 py-2 text-left font-medium text-ink-soft hover:bg-brand-soft hover:text-brand';
const mobileItem = 'flex min-h-11 w-full items-center text-left font-medium text-ink-soft hover:text-brand';

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      width={16}
      height={16}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
    >
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

/** One entry of a menu: a link to a section, or the button that opens the feedback dialog. */
function Entry({
  target,
  label,
  sections,
  className,
  onDone,
  onFeedback,
}: {
  target: NavTarget;
  label: string;
  sections: boolean;
  className: string;
  onDone: () => void;
  onFeedback: () => void;
}) {
  if ('feedback' in target) {
    return (
      <button
        type="button"
        aria-haspopup="dialog"
        className={className}
        onClick={() => {
          onDone();
          onFeedback();
        }}
      >
        {label}
      </button>
    );
  }
  if (sections) {
    return (
      <a
        href={`#${target.id}`}
        className={className}
        onClick={(e) => {
          e.preventDefault();
          onDone();
          scrollToId(target.id);
        }}
      >
        {label}
      </a>
    );
  }
  return (
    <Link href={`/#${target.id}`} className={className} onClick={onDone}>
      {label}
    </Link>
  );
}

interface NavProps {
  /** True on the landing page, where the links scroll within the page. Elsewhere they go to "/#section". */
  sections: boolean;
  /** The watched section currently on screen; null at the very top. */
  active: string | null;
  onFeedback: () => void;
}

export function DesktopNav({ sections, active, onFeedback }: NavProps) {
  const t = useTranslations('Landing.nav');
  const [openKey, setOpenKey] = useState<NavGroup['key'] | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const focusFirst = useRef(false);

  useEffect(() => {
    if (!openKey) return;
    const outside = (e: Event) => {
      if (!navRef.current?.contains(e.target as Node)) setOpenKey(null);
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpenKey(null);
      navRef.current?.querySelector<HTMLElement>(`[data-trigger="${openKey}"]`)?.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', onKey);
    };
  }, [openKey]);

  useEffect(() => {
    if (openKey && focusFirst.current) {
      focusFirst.current = false;
      navRef.current?.querySelector<HTMLElement>(`[data-panel="${openKey}"] a, [data-panel="${openKey}"] button`)?.focus();
    }
  }, [openKey]);

  const onTriggerKey = (e: KeyboardEvent<HTMLButtonElement>, key: NavGroup['key']) => {
    if (e.key !== 'ArrowDown') return;
    e.preventDefault();
    focusFirst.current = true;
    if (openKey === key) {
      navRef.current?.querySelector<HTMLElement>(`[data-panel="${key}"] a, [data-panel="${key}"] button`)?.focus();
      focusFirst.current = false;
    } else {
      setOpenKey(key);
    }
  };

  const onPanelKey = (e: KeyboardEvent<HTMLUListElement>) => {
    const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('a, button'));
    const index = items.indexOf(document.activeElement as HTMLElement);
    const move = (to: number) => {
      e.preventDefault();
      items[(to + items.length) % items.length]?.focus();
    };
    if (e.key === 'ArrowDown') move(index + 1);
    else if (e.key === 'ArrowUp') move(index - 1);
    else if (e.key === 'Home') move(0);
    else if (e.key === 'End') move(items.length - 1);
  };

  return (
    <nav ref={navRef} aria-label={t('sectionsLabel')} className="hidden items-center gap-0.5 lg:flex">
      {sections ? (
        <a
          href={`#${SECTION_IDS.home}`}
          onClick={toTop}
          aria-current={active === null ? 'location' : undefined}
          className={`${topLevel} ${active === null ? topLevelOn : topLevelOff}`}
        >
          {t('home')}
        </a>
      ) : (
        <Link href="/" className={`${topLevel} ${topLevelOff}`}>
          {t('home')}
        </Link>
      )}
      {NAV_GROUPS.map((group) => {
        const open = openKey === group.key;
        const current = active !== null && group.sections.includes(active);
        return (
          <div key={group.key} className="relative">
            <button
              type="button"
              data-trigger={group.key}
              aria-expanded={open}
              aria-controls={`nav-panel-${group.key}`}
              onClick={() => setOpenKey(open ? null : group.key)}
              onKeyDown={(e) => onTriggerKey(e, group.key)}
              className={`${topLevel} ${open || current ? topLevelOn : topLevelOff}`}
            >
              {t(`groups.${group.key}`)}
              <Chevron open={open} />
            </button>
            {open && (
              <ul
                id={`nav-panel-${group.key}`}
                data-panel={group.key}
                onKeyDown={onPanelKey}
                className="w2o-menu absolute left-0 top-full z-50 mt-2 grid min-w-60 gap-0.5 rounded-xl border border-line bg-surface p-1.5 shadow-lg"
              >
                {group.items.map((item) => (
                  <li key={item.key}>
                    <Entry
                      target={item.target}
                      label={t(`items.${item.key}`)}
                      sections={sections}
                      className={panelItem}
                      onDone={() => setOpenKey(null)}
                      onFeedback={onFeedback}
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
      <Link href="/pricing" className={`${topLevel} ${topLevelOff}`}>
        {t('pricing')}
      </Link>
    </nav>
  );
}

export function MobileNav({ sections, active, onFeedback, onNavigate }: NavProps & { onNavigate: () => void }) {
  const t = useTranslations('Landing.nav');
  const baseId = useId();
  const [openKey, setOpenKey] = useState<NavGroup['key'] | null>(null);

  return (
    <ul className="grid divide-y divide-line" aria-label={t('sectionsLabel')}>
      <li>
        {sections ? (
          <a
            href={`#${SECTION_IDS.home}`}
            aria-current={active === null ? 'location' : undefined}
            onClick={(e) => {
              toTop(e);
              onNavigate();
            }}
            className={mobileItem}
          >
            {t('home')}
          </a>
        ) : (
          <Link href="/" onClick={onNavigate} className={mobileItem}>
            {t('home')}
          </Link>
        )}
      </li>
      {NAV_GROUPS.map((group) => {
        const open = openKey === group.key;
        const buttonId = `${baseId}-b-${group.key}`;
        const panelId = `${baseId}-p-${group.key}`;
        return (
          <li key={group.key}>
            <button
              type="button"
              id={buttonId}
              aria-expanded={open}
              aria-controls={panelId}
              onClick={() => setOpenKey(open ? null : group.key)}
              className={`${mobileItem} justify-between`}
            >
              {t(`groups.${group.key}`)}
              <Chevron open={open} />
            </button>
            <div
              id={panelId}
              role="region"
              aria-labelledby={buttonId}
              className={`grid transition-[grid-template-rows] duration-200 ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
            >
              <div className="overflow-hidden" {...(open ? {} : { inert: true })}>
                <ul className="mb-2 ml-3 grid border-l border-line pl-3">
                  {group.items.map((item) => (
                    <li key={item.key}>
                      <Entry
                        target={item.target}
                        label={t(`items.${item.key}`)}
                        sections={sections}
                        className={mobileItem}
                        onDone={onNavigate}
                        onFeedback={onFeedback}
                      />
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </li>
        );
      })}
      <li>
        <Link href="/pricing" onClick={onNavigate} className={mobileItem}>
          {t('pricing')}
        </Link>
      </li>
    </ul>
  );
}
