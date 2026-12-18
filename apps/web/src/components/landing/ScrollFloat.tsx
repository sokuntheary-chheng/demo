'use client';

import { useEffect } from 'react';

/**
 * Cards marked data-float rise a little from below when they scroll into view. The observer only sets or removes
 * data-in; the movement is CSS. A card below the screen is reset, so it plays again when you scroll back to it.
 */
export default function ScrollFloat() {
  useEffect(() => {
    const targets = document.querySelectorAll<HTMLElement>('[data-float]');
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) entry.target.setAttribute('data-in', '');
          else if (entry.boundingClientRect.top > 0) entry.target.removeAttribute('data-in');
        }
      },
      { threshold: 0.1, rootMargin: '0px 0px -6% 0px' },
    );
    targets.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);
  return null;
}
