'use client';

import { useEffect, useState } from 'react';

/** The pages scroll inside the app's main area, not the window. */
const scroller = () => document.querySelector('main');

const WIDE = '(min-width: 1024px)';

interface Props<Id extends string> {
  ids: readonly Id[];
  label: string;
  labelFor: (id: Id) => string;
  backToTopLabel: string;
  ready?: boolean;
  danger?: Id;
}

/**
 * One navigation for a long page. Below the lg breakpoint it is a row of tabs frozen at the top of the scroll area;
 * from lg up it is a list down the left side. It follows the section in view and scrolls only the main area, so the
 * browser window never moves. Put it and the content as two children of a grid with a lg:grid-cols-[11rem_1fr] column.
 */
export default function SectionNav<Id extends string>({ ids, label, labelFor, backToTopLabel, ready = true, danger }: Props<Id>) {
  const [active, setActive] = useState<Id>(ids[0]);
  const [showTop, setShowTop] = useState(false);

  useEffect(() => {
    const root = scroller();
    if (!root || !ready) return;
    const update = () => {
      setShowTop(root.scrollTop > 400);
      const atBottom = root.scrollTop + root.clientHeight >= root.scrollHeight - 2;
      const line = root.getBoundingClientRect().top + root.clientHeight * 0.35;
      let current: Id = ids[0];
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= line) current = id;
      }
      setActive(atBottom ? ids[ids.length - 1] : current);
    };
    update();
    root.addEventListener('scroll', update, { passive: true });
    return () => root.removeEventListener('scroll', update);
  }, [ids, ready]);

  function go(event: React.MouseEvent<HTMLAnchorElement>, id: Id) {
    const root = scroller();
    const target = document.getElementById(id);
    if (!root || !target) return;
    event.preventDefault();
    setActive(id);
    const bar = event.currentTarget.closest('nav');
    const offset = window.matchMedia(WIDE).matches ? 16 : (bar?.getBoundingClientRect().height ?? 0) + 8;
    const top = root.scrollTop + target.getBoundingClientRect().top - root.getBoundingClientRect().top - offset;
    root.scrollTo({ top, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    history.replaceState(null, '', `#${id}`);
  }

  return (
    <>
      <nav
        aria-label={label}
        className="sticky top-0 z-30 -mx-6 border-b border-line bg-canvas/95 px-6 backdrop-blur lg:top-4 lg:mx-0 lg:self-start lg:border-0 lg:bg-transparent lg:px-0 lg:backdrop-blur-none"
      >
        <ul className="flex gap-6 overflow-x-auto overflow-y-hidden [scrollbar-width:none] lg:grid lg:gap-1 lg:overflow-visible [&::-webkit-scrollbar]:hidden">
          {ids.map((id) => (
            <li key={id} className="shrink-0">
              <a
                href={`#${id}`}
                aria-current={active === id ? 'true' : undefined}
                onClick={(event) => go(event, id)}
                className={`block border-b-2 py-3 text-sm font-medium lg:rounded-lg lg:border-b-0 lg:px-3 lg:py-1.5 lg:text-base ${
                  active === id
                    ? 'border-brand text-brand lg:bg-brand-soft lg:text-brand-dark'
                    : `border-transparent hover:text-ink lg:hover:bg-brand-soft ${id === danger ? 'text-danger' : 'text-ink-soft'}`
                }`}
              >
                {labelFor(id)}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      {showTop && (
        <button
          type="button"
          aria-label={backToTopLabel}
          onClick={() => scroller()?.scrollTo({ top: 0, behavior: 'smooth' })}
          className="fixed bottom-6 right-4 z-40 grid h-11 w-11 place-items-center rounded-full bg-brand text-white shadow-lg hover:bg-brand-dark lg:right-8"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 19V5M5 12l7-7 7 7" />
          </svg>
        </button>
      )}
    </>
  );
}
