'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import Icon from '../shell/Icon';

const AUTO_MS = 3500;
const QUIET_MS = 5000;

const arrowClass =
  'absolute top-[38%] z-10 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-line bg-surface text-ink shadow-md transition hover:bg-brand-soft hover:text-brand disabled:pointer-events-none disabled:opacity-0';

function PlayPause({ playing }: { playing: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" width={16} height={16} fill="currentColor">
      {playing ? <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" /> : <path d="M8 5.5v13l11-6.5z" />}
    </svg>
  );
}

/**
 * A single row of cards that scrolls sideways. The row is a native scroller (touch, trackpad, wheel and keyboard
 * all work); the arrows and dots only move it one card at a time. It also advances by itself, one card every few
 * seconds, and starts again from the first card after the last. It stands still while the pointer or keyboard focus
 * is on it, for a few seconds after any manual move, when it is off screen, when the visitor has paused it, and for
 * visitors who ask for reduced motion.
 */
export default function FeatureCarousel({ items }: { items: ReactNode[] }) {
  const t = useTranslations('Landing.platform.carousel');
  const root = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLUListElement>(null);
  const lastTouched = useRef(0);
  const [active, setActive] = useState(0);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(true);
  const [hovering, setHovering] = useState(false);
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(true);

  const step = useCallback(() => {
    const first = track.current?.firstElementChild as HTMLElement | null;
    if (!first || !track.current) return 0;
    const gap = parseFloat(getComputedStyle(track.current).columnGap) || 0;
    return first.offsetWidth + gap;
  }, []);

  const update = useCallback(() => {
    const el = track.current;
    const size = step();
    if (!el || !size) return;
    const max = el.scrollWidth - el.clientWidth;
    setCanPrev(el.scrollLeft > 4);
    setCanNext(el.scrollLeft < max - 4);
    setActive(el.scrollLeft >= max - 4 ? items.length - 1 : Math.round(el.scrollLeft / size));
  }, [items.length, step]);

  useEffect(() => {
    update();
    const el = track.current;
    if (!el) return;
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [update]);

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(query.matches);
    const onChange = () => setReduced(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry?.isIntersecting ?? false), { threshold: 0.4 });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const scrollTo = useCallback(
    (left: number) => {
      track.current?.scrollTo({ left, behavior: reduced ? 'auto' : 'smooth' });
    },
    [reduced],
  );

  const playing = !reduced && !paused && !hovering && !focused && visible;

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      const el = track.current;
      if (!el || document.hidden || Date.now() - lastTouched.current < QUIET_MS) return;
      const max = el.scrollWidth - el.clientWidth;
      scrollTo(el.scrollLeft >= max - 4 ? 0 : el.scrollLeft + step());
    }, AUTO_MS);
    return () => clearInterval(timer);
  }, [playing, scrollTo, step]);

  const manual = (left: number) => {
    lastTouched.current = Date.now();
    scrollTo(left);
  };

  return (
    <div
      ref={root}
      className="relative mt-12"
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
      onFocus={(e) => setFocused(e.target.matches(':focus-visible'))}
      onBlur={() => setFocused(false)}
    >
      <button
        type="button"
        aria-label={t('prev')}
        disabled={!canPrev}
        onClick={() => manual((track.current?.scrollLeft ?? 0) - step())}
        className={`${arrowClass} -left-3 lg:-left-5`}
      >
        <span className="rotate-180">
          <Icon name="arrowRight" size={18} strokeWidth={2.2} />
        </span>
      </button>
      <button
        type="button"
        aria-label={t('next')}
        disabled={!canNext}
        onClick={() => manual((track.current?.scrollLeft ?? 0) + step())}
        className={`${arrowClass} -right-3 lg:-right-5`}
      >
        <Icon name="arrowRight" size={18} strokeWidth={2.2} />
      </button>

      <ul
        ref={track}
        tabIndex={0}
        aria-label={t('label')}
        onScroll={update}
        onPointerDown={() => (lastTouched.current = Date.now())}
        onWheel={() => (lastTouched.current = Date.now())}
        className="-my-4 flex snap-x snap-mandatory gap-5 overflow-x-auto px-1 py-4 [scrollbar-width:none] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand [&::-webkit-scrollbar]:hidden"
      >
        {items.map((item, i) => (
          <li key={i} className="flex w-[86%] shrink-0 snap-start sm:w-[calc((100%-1.25rem)/2)] lg:w-[calc((100%-2.5rem)/3)]">
            {item}
          </li>
        ))}
      </ul>

      <div className="mt-4 flex items-center justify-center gap-3">
        <div role="group" aria-label={t('dots')} className="flex">
          {items.map((_, i) => (
            <button
              key={i}
              type="button"
              aria-label={t('goTo', { n: i + 1 })}
              aria-current={i === active ? 'true' : undefined}
              onClick={() => manual(i * step())}
              className="grid h-6 w-6 place-items-center"
            >
              <span className={`h-2 rounded-full transition-all duration-200 ${i === active ? 'w-5 bg-brand' : 'w-2 bg-line'}`} />
            </button>
          ))}
        </div>
        {!reduced && (
          <button
            type="button"
            aria-label={paused ? t('play') : t('pause')}
            aria-pressed={paused}
            onClick={() => setPaused((p) => !p)}
            className="grid h-8 w-8 place-items-center rounded-full border border-line text-ink-soft transition hover:bg-brand-soft hover:text-brand"
          >
            <PlayPause playing={!paused} />
          </button>
        )}
      </div>
    </div>
  );
}
