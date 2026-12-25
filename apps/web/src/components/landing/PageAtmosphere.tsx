import type { CSSProperties } from 'react';

interface Star {
  left: number;
  top: number;
  size: number;
  opacity: number;
  twinkle: boolean;
  duration: number;
  delay: number;
}

function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const COUNT = 72;

/** Fixed seed, so the server and the browser draw the same stars. Mostly small, some medium, a few large. */
const STARS: Star[] = (() => {
  const rand = seeded(20261224);
  return Array.from({ length: COUNT }, (_, i) => {
    const roll = rand();
    const big = roll > 0.9;
    const medium = !big && roll > 0.62;
    const size = big ? 22 + rand() * 8 : medium ? 13 + rand() * 5 : 7 + rand() * 3;
    return {
      left: Math.round(rand() * 1000) / 10,
      top: Math.round(((i + rand()) / COUNT) * 1000) / 10,
      size: Math.round(size),
      opacity: Math.round((0.5 + rand() * 0.45) * 100) / 100,
      twinkle: rand() < 0.55,
      duration: Math.round((big ? 6 + rand() * 4 : 3.5 + rand() * 4.5) * 10) / 10,
      delay: -Math.round(rand() * 80) / 10,
    };
  });
})();

/** A four-pointed sparkle with curved sides. */
const SPARKLE = 'M50 0C53 32 68 47 100 50C68 53 53 68 50 100C47 68 32 53 0 50C32 47 47 32 50 0Z';

/** The page background: a soft sky and scattered sparkles. Sits behind the sections and never takes clicks. */
export default function PageAtmosphere() {
  return (
    <div aria-hidden className="w2o-sky pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <svg width="0" height="0" className="absolute" focusable="false">
        <defs>
          <linearGradient id="w2o-spark-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" style={{ stopColor: 'var(--spark-a)' }} />
            <stop offset="1" style={{ stopColor: 'var(--spark-b)' }} />
          </linearGradient>
          <symbol id="w2o-spark" viewBox="0 0 100 100">
            <path d={SPARKLE} fill="url(#w2o-spark-grad)" />
          </symbol>
        </defs>
      </svg>
      {STARS.map((s, i) => (
        <svg
          key={i}
          width={s.size}
          height={s.size}
          focusable="false"
          className={`w2o-star ${s.twinkle ? 'w2o-star-twinkle' : ''}`}
          style={
            {
              left: `${s.left}%`,
              top: `${s.top}%`,
              marginLeft: -s.size / 2,
              marginTop: -s.size / 2,
              '--o': s.opacity,
              '--dur': `${s.duration}s`,
              '--delay': `${s.delay}s`,
            } as CSSProperties
          }
        >
          <use href="#w2o-spark" />
        </svg>
      ))}
    </div>
  );
}
