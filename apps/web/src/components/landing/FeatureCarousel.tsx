'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState, type FocusEvent, type ReactNode, type TouchEvent } from 'react';
import { flushSync } from 'react-dom';
import { MovingArrow } from './parts';

const AUTO_MS = 3200;
const GAP = '1.75rem';
const SWIPE_PX = 50;

const arrowClass =
  'absolute top-1/2 z-20 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-line bg-surface text-ink shadow-md transition hover:bg-brand-soft hover:text-brand';

function PlayPause({ playing }: { playing: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" width={16} height={16} fill="currentColor">
      {playing ? <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" /> : <path d="M8 5.5v13l11-6.5z" />}
    </svg>
  );
}

/**
 * Cards in a loop with the current one in the middle, larger and taller than its two neighbours. It moves on by one
 * card every few seconds, as if the right arrow were pressed, and goes round again after the last card. It stands still
 * while the mouse is over the cards, while keyboard focus is inside, when it is off screen or the tab is hidden, when
 * the visitor has paused it, and for visitors who ask for reduced motion. When the mouse leaves it carries on.
 * `anchors` are the element ids of the cards: a menu link to one of them brings that card to the middle.
 */
export default function FeatureCarousel({ items, anchors }: { items: ReactNode[]; anchors: readonly string[] }) {
  const t = useTranslations('Landing.platform.carousel');
  const count = items.length;
  const root = useRef<HTMLDivElement>(null);
  const touchStart = useRef<number | null>(null);
  const [index, setIndex] = useState(0);
  const [hovering, setHovering] = useState(false);
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(true);

  const go = useCallback((by: number) => setIndex((i) => (i + by + count) % count), [count]);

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
    const observer = new IntersectionObserver(([entry]) => setVisible(entry?.isIntersecting ?? false), { threshold: 0.3 });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onReveal = (event: Event) => {
      const at = anchors.indexOf((event as CustomEvent<string>).detail);
      if (at >= 0) flushSync(() => setIndex(at));
    };
    window.addEventListener('w2o:reveal', onReveal);
    return () => window.removeEventListener('w2o:reveal', onReveal);
  }, [anchors]);

  const playing = !reduced && !paused && !hovering && !focused && visible;

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      if (!document.hidden) go(1);
    }, AUTO_MS);
    return () => clearInterval(timer);
  }, [playing, index, go]);

  const onFocus = (event: FocusEvent) => setFocused(event.target.matches(':focus-visible'));

  const onTouchEnd = (event: TouchEvent) => {
    const from = touchStart.current;
    touchStart.current = null;
    if (from === null) return;
    const dx = event.changedTouches[0].clientX - from;
    if (Math.abs(dx) > SWIPE_PX) go(dx < 0 ? 1 : -1);
  };

  return (
    <div
      ref={root}
      className="mt-12"
      role="group"
      aria-roledescription="carousel"
      aria-label={t('label')}
      onFocus={onFocus}
      onBlur={() => setFocused(false)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') go(-1);
        if (e.key === 'ArrowRight') go(1);
      }}
    >
      <div className="relative">
        <button type="button" aria-label={t('prev')} onClick={() => go(-1)} className={`${arrowClass} -left-3 lg:-left-5`}>
          <span className="rotate-180">
            <MovingArrow size={18} strokeWidth={2.2} />
          </span>
        </button>
        <button type="button" aria-label={t('next')} onClick={() => go(1)} className={`${arrowClass} -right-3 lg:-right-5`}>
          <MovingArrow size={18} strokeWidth={2.2} />
        </button>

        <ul
          className="grid overflow-x-clip py-10"
          onPointerEnter={(e) => e.pointerType === 'mouse' && setHovering(true)}
          onPointerLeave={() => setHovering(false)}
          onTouchStart={(e) => (touchStart.current = e.touches[0].clientX)}
          onTouchEnd={onTouchEnd}
        >
          {items.map((item, i) => {
            let offset = (((i - index) % count) + count) % count;
            if (offset > count / 2) offset -= count;
            const center = offset === 0;
            const hidden = Math.abs(offset) > 1;
            return (
              <li
                key={i}
                aria-hidden={hidden || undefined}
                inert={hidden}
                className="col-start-1 row-start-1 flex w-[min(84vw,23rem)] justify-self-center transition-[transform,opacity] duration-700 ease-out motion-reduce:transition-none"
                style={{
                  transform: `translateX(calc(${offset} * (100% + ${GAP}))) scale(${center ? 1.08 : 0.92})`,
                  opacity: hidden ? 0 : center ? 1 : 0.9,
                  zIndex: center ? 10 : hidden ? 0 : 5,
                  pointerEvents: hidden ? 'none' : undefined,
                }}
              >
                {item}
              </li>
            );
          })}
        </ul>
      </div>

      <div className="mt-2 flex items-center justify-center gap-3">
        <div role="group" aria-label={t('dots')} className="flex">
          {items.map((_, i) => (
            <button
              key={i}
              type="button"
              aria-label={t('goTo', { n: i + 1 })}
              aria-current={i === index ? 'true' : undefined}
              onClick={() => setIndex(i)}
              className="grid h-6 w-6 place-items-center"
            >
              <span className={`h-2 rounded-full transition-all duration-200 ${i === index ? 'w-5 bg-brand' : 'w-2 bg-line'}`} />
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
