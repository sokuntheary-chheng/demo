import type { CSSProperties } from 'react';

const WIDTH = 2400;
const HEIGHT = 300;

/**
 * A wave that repeats every `period` units. The picture is two screens wide and slides left by half its width, so a
 * period that divides 1200 makes the loop seamless.
 */
function wavePath(period: number, amplitude: number, y: number) {
  const half = period / 2;
  let d = `M0 ${y} Q${period / 4} ${y - amplitude * 2} ${half} ${y}`;
  for (let x = period; x <= WIDTH; x += half) d += ` T${x} ${y}`;
  return d;
}

const LAYERS = [
  { fill: 'a', period: 1200, amplitude: 46, y: 120, bottom: '34%', seconds: 90, reverse: false, line: false },
  { fill: 'b', period: 600, amplitude: 30, y: 150, bottom: '18%', seconds: 64, reverse: true, line: true },
  { fill: 'c', period: 400, amplitude: 22, y: 190, bottom: '0%', seconds: 46, reverse: false, line: true },
] as const;

/** Slow, layered waves pinned to the bottom of the screen, behind the page, so they stay put while it scrolls. Decoration only. */
export default function WaveBand() {
  return (
    <div
      aria-hidden
      className="w2o-waves pointer-events-none fixed inset-x-0 bottom-0 -z-[5] h-[38vh] overflow-hidden"
      style={{ maskImage: 'linear-gradient(to bottom, transparent 0%, #000 38%)', WebkitMaskImage: 'linear-gradient(to bottom, transparent 0%, #000 38%)' }}
    >
      {LAYERS.map((l) => {
        const d = wavePath(l.period, l.amplitude, l.y);
        return (
          <svg
            key={l.fill}
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            preserveAspectRatio="none"
            className={`w2o-wave ${l.reverse ? 'w2o-wave-rev' : ''}`}
            style={{ bottom: l.bottom, height: '60%', '--dur': `${l.seconds}s` } as CSSProperties}
          >
            <path d={`${d} V${HEIGHT} H0 Z`} className={`w2o-wave-fill-${l.fill}`} />
            {l.line && <path d={d} className="w2o-wave-line" />}
          </svg>
        );
      })}
    </div>
  );
}
