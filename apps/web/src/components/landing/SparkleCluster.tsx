import type { CSSProperties } from 'react';

export interface SparkleSpot {
  /** Position inside the parent, in percent. May lie a little outside it. */
  x: number;
  y: number;
  size: number;
  opacity?: number;
  seconds?: number;
  delay?: number;
  /** Hide on phones, where the text fills the width. */
  desktopOnly?: boolean;
}

/** A handful of sparkles placed by hand around something, such as a title. The parent must be `relative`. */
export default function SparkleCluster({ spots }: { spots: readonly SparkleSpot[] }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {spots.map((s, i) => (
        <svg
          key={i}
          width={s.size}
          height={s.size}
          focusable="false"
          className={`w2o-star w2o-star-twinkle ${s.desktopOnly ? 'hidden sm:block' : ''}`}
          style={
            {
              left: `${s.x}%`,
              top: `${s.y}%`,
              marginLeft: -s.size / 2,
              marginTop: -s.size / 2,
              '--o': s.opacity ?? 0.9,
              '--dur': `${s.seconds ?? 5}s`,
              '--delay': `${s.delay ?? 0}s`,
            } as CSSProperties
          }
        >
          <use href="#w2o-spark" />
        </svg>
      ))}
    </div>
  );
}
